import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import User from "../src/models/User.js";
import DriverProfile from "../src/models/DriverProfile.js";
import Cab from "../src/models/Cab.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const authCookies = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "test_csrf_token_1234567890abcdef";
    return {
        cookies: [`${process.env.COOKIE_NAME}=${token}`, `cabpool_csrf=${csrf}`],
        csrf
    };
};

describe("Phase 2: Driver Approval, Online Toggle, Fare & Location/Doc Privacy", () => {
    beforeAll(async () => {
        process.env.JWT_SECRET = "test_secret_key_for_cabpool_32_chars";
        process.env.COOKIE_NAME = "cabpool_token";
        await setupTestDb();
    }, 60000);

    afterAll(async () => {
        await teardownTestDb();
    });

    beforeEach(async () => {
        await clearTestDb();
    });

    it("blocks unapproved drivers from going online and blocks riders from admin doc queue", async () => {
        const driver = await User.create({
            name: "New Driver",
            email: "driver1@gmail.com",
            passwordHash: "hashed",
            age: 28,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const rider = await User.create({
            name: "Rider One",
            email: "rider1@gmail.com",
            passwordHash: "hashed",
            age: 22,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        const driverAuth = authCookies(driver._id);
        const riderAuth = authCookies(rider._id);

        // Rider cannot access admin verification documents
        const adminQueueRes = await request(app)
            .get("/api/admin/driver-verification/pending")
            .set("Cookie", riderAuth.cookies);
        expect(adminQueueRes.status).toBe(StatusCodes.FORBIDDEN);

        // Unapproved driver cannot add a vehicle
        const addCabRes = await request(app)
            .post("/api/drivers/vehicles")
            .set("Cookie", driverAuth.cookies)
            .set("x-csrf-token", driverAuth.csrf)
            .send({
                vehicleNumber: "DL01AB1234",
                vehicleModel: "Swift Dzire",
                vehicleType: "SEDAN",
                totalSeats: 4,
                luggageCapacity: 2,
                fare: 500,
                rcDocumentKey: "docs/rc-12345"
            });
        expect(addCabRes.status).toBe(StatusCodes.FORBIDDEN);

        // Even if profile & cab exist in PENDING state, driver cannot go online
        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL1234567890",
            licenseDocumentKey: "docs/dl-123",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "PENDING"
        });
        const pendingCab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01AB1234",
            vehicleModel: "Swift Dzire",
            vehicleType: "SEDAN",
            totalSeats: 4,
            rcDocumentKey: "docs/rc-12345",
            verificationStatus: "PENDING"
        });

        const goOnlineRes = await request(app)
            .patch(`/api/drivers/vehicles/${pendingCab._id}`)
            .set("Cookie", driverAuth.cookies)
            .set("x-csrf-token", driverAuth.csrf)
            .send({ isOnline: true, lng: 77.123456, lat: 28.765432 });
        expect(goOnlineRes.status).toBe(StatusCodes.FORBIDDEN);

        const onlineList = await request(app)
            .get("/api/drivers/cabs/online")
            .set("Cookie", riderAuth.cookies);
        expect(onlineList.status).toBe(StatusCodes.OK);
        expect(onlineList.body.data).toHaveLength(0);
    });

    it("fuzzes online cab coordinates, hides docs, and clears location when offline", async () => {
        const driver = await User.create({
            name: "Approved Driver",
            email: "driver2@gmail.com",
            passwordHash: "hashed",
            age: 30,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const rider = await User.create({
            name: "Browsing Rider",
            email: "rider2@gmail.com",
            passwordHash: "hashed",
            age: 23,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL9876543210",
            licenseDocumentKey: "docs/dl-secret",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "APPROVED"
        });
        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL09XY9999",
            vehicleModel: "Ertiga",
            vehicleType: "SUV",
            totalSeats: 6,
            luggageCapacity: 4,
            fare: 450,
            rcDocumentKey: "docs/rc-secret",
            verificationStatus: "APPROVED"
        });

        const driverAuth = authCookies(driver._id);
        const riderAuth = authCookies(rider._id);

        // Driver sets fare & goes online
        const onlineRes = await request(app)
            .patch(`/api/drivers/vehicles/${cab._id}`)
            .set("Cookie", driverAuth.cookies)
            .set("x-csrf-token", driverAuth.csrf)
            .send({ isOnline: true, fare: 600, lng: 77.123456, lat: 28.765432 });
        expect(onlineRes.status).toBe(StatusCodes.OK);
        expect(onlineRes.body.data.isOnline).toBe(true);
        expect(onlineRes.body.data.fare).toBe(600);

        // Browsing rider sees approximate location, no exact coordinates, no private docs
        const listRes = await request(app)
            .get("/api/drivers/cabs/online")
            .set("Cookie", riderAuth.cookies);
        expect(listRes.status).toBe(StatusCodes.OK);
        expect(listRes.body.data).toHaveLength(1);
        const listedCab = listRes.body.data[0];
        expect(listedCab.fare).toBe(600);
        expect(listedCab.rcDocumentKey).toBeUndefined();
        expect(listedCab.driverId).toBeUndefined();
        expect(listedCab.approximateLocation.coordinates).not.toEqual([77.123456, 28.765432]);

        // Driver goes offline -> location history cleared
        const offlineRes = await request(app)
            .patch(`/api/drivers/vehicles/${cab._id}`)
            .set("Cookie", driverAuth.cookies)
            .set("x-csrf-token", driverAuth.csrf)
            .send({ isOnline: false });
        expect(offlineRes.status).toBe(StatusCodes.OK);
        expect(offlineRes.body.data.isOnline).toBe(false);
        expect(offlineRes.body.data.lastLocationAt).toBeNull();
        expect(offlineRes.body.data.location).toBeUndefined();
    });
});
