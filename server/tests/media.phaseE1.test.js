import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import User from "../src/models/User.js";
import DriverProfile from "../src/models/DriverProfile.js";
import Cab from "../src/models/Cab.js";
import Booking from "../src/models/Booking.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const authCookies = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "test_csrf_token_1234567890abcdef";
    return {
        cookies: [`${process.env.COOKIE_NAME}=${token}`, `cabpool_csrf=${csrf}`],
        csrf
    };
};

async function createSampleJpegWithExif() {
    return sharp({
        create: { width: 800, height: 600, channels: 3, background: { r: 80, g: 120, b: 220 } }
    })
        .jpeg()
        .withMetadata({
            exif: {
                IFD0: { Make: "TestPhone", ImageDescription: "GPS:28.54,77.19" }
            }
        })
        .toBuffer();
}

describe("Phase E Part 1: Media Pipeline, EXIF Stripping, Signed Docs & Number Plate Privacy", () => {
    beforeAll(async () => {
        process.env.JWT_SECRET = "test_secret_key_for_cabpool_32_chars";
        process.env.COOKIE_NAME = "cabpool_token";
        process.env.STORAGE_PROVIDER = "local";
        await setupTestDb();
    }, 60000);

    afterAll(async () => {
        await teardownTestDb();
    });

    beforeEach(async () => {
        await clearTestDb();
    });

    it("rejects wrong file types, fake extensions, oversized (>5MB) and corrupted images", async () => {
        const user = await User.create({
            name: "Upload Tester",
            email: "up@gmail.com",
            passwordHash: "h",
            age: 24,
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const auth = authCookies(user._id);

        // Fake .jpg extension containing plain text
        const fakeRes = await request(app)
            .post("/api/media/profile-photo")
            .set("Cookie", auth.cookies)
            .set("x-csrf-token", auth.csrf)
            .attach("image", Buffer.from("not actually a jpeg"), "fake.jpg");
        expect(fakeRes.status).toBe(StatusCodes.BAD_REQUEST);

        // Corrupted bytes with valid JPEG SOI header
        const corruptRes = await request(app)
            .post("/api/media/profile-photo")
            .set("Cookie", auth.cookies)
            .set("x-csrf-token", auth.csrf)
            .attach("image", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]), "corrupt.jpg");
        expect(corruptRes.status).toBe(StatusCodes.BAD_REQUEST);

        // Oversized (>5MB)
        const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 100, 0);
        const bigRes = await request(app)
            .post("/api/media/profile-photo")
            .set("Cookie", auth.cookies)
            .set("x-csrf-token", auth.csrf)
            .attach("image", bigBuf, "big.jpg");
        expect(bigRes.status).toBe(StatusCodes.BAD_REQUEST);
    });

    it("strips EXIF/GPS metadata, hides number plate until accepted, restricts private docs & cleans up on delete", async () => {
        const driver = await User.create({
            name: "Photo Driver",
            email: "pd@gmail.com",
            phone: "9800001122",
            passwordHash: "h",
            age: 31,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const rider = await User.create({
            name: "Photo Rider",
            email: "pr@gmail.com",
            passwordHash: "h",
            age: 22,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL01PHOTO123",
            licenseDocumentKey: "docs/placeholder",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "APPROVED"
        });

        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01SECRET99",
            vehicleModel: "Dzire",
            vehicleType: "SEDAN",
            color: "Silver",
            totalSeats: 4,
            luggageCapacity: 2,
            fare: 500,
            rcDocumentKey: "docs/rc",
            verificationStatus: "APPROVED",
            isOnline: true
        });

        const dAuth = authCookies(driver._id);
        const rAuth = authCookies(rider._id);
        const jpegWithExif = await createSampleJpegWithExif();

        // 1. Driver uploads profile photo -> stored WebP has NO EXIF/GPS, and resets DriverProfile to PENDING
        const profUp = await request(app)
            .post("/api/media/profile-photo")
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .attach("image", jpegWithExif, "avatar.jpg");
        expect(profUp.status).toBe(StatusCodes.CREATED);

        const storedAvatarPath = path.resolve(process.cwd(), "uploads/public", profUp.body.data.key);
        const storedAvatarBuf = await fs.readFile(storedAvatarPath);
        const meta = await sharp(storedAvatarBuf).metadata();
        expect(meta.format).toBe("webp");
        expect(meta.exif).toBeUndefined();

        const profAfter = await DriverProfile.findOne({ userId: driver._id });
        expect(profAfter.verificationStatus).toBe("PENDING");

        // 2. Driver uploads private licence doc -> rider CANNOT access signed URL
        const privUp = await request(app)
            .post("/api/media/private-doc")
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .attach("image", jpegWithExif, "licence.jpg");
        expect(privUp.status).toBe(StatusCodes.CREATED);

        const riderPrivAttempt = await request(app)
            .get(privUp.body.data.signedUrl)
            .set("Cookie", rAuth.cookies);
        expect(riderPrivAttempt.status).toBe(StatusCodes.FORBIDDEN);

        const driverPrivAttempt = await request(app)
            .get(privUp.body.data.signedUrl)
            .set("Cookie", dAuth.cookies);
        expect(driverPrivAttempt.status).toBe(StatusCodes.OK);

        // 3. Number plate hidden before booking acceptance, shown after acceptance
        const beforeAccept = await request(app)
            .get(`/api/drivers/cabs/${cab._id}`)
            .set("Cookie", rAuth.cookies);
        expect(beforeAccept.status).toBe(StatusCodes.OK);
        expect(beforeAccept.body.data.cab.vehicleNumber).toBeUndefined();

        await Booking.create({
            cabId: cab._id,
            driverId: driver._id,
            riderId: rider._id,
            pickup: { name: "Campus", location: { type: "Point", coordinates: [77.13, 28.81] } },
            drop: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            estimatedFare: 500,
            status: "ACCEPTED"
        });

        const afterAccept = await request(app)
            .get(`/api/drivers/cabs/${cab._id}`)
            .set("Cookie", rAuth.cookies);
        expect(afterAccept.status).toBe(StatusCodes.OK);
        expect(afterAccept.body.data.cab.vehicleNumber).toBe("DL01SECRET99");

        // 4. Account deletion removes stored profile image
        const delRes = await request(app)
            .delete("/api/auth/me")
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf);
        expect(delRes.status).toBe(StatusCodes.OK);

        await expect(fs.access(storedAvatarPath)).rejects.toThrow();
    });
});
