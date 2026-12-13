import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import User from "../src/models/User.js";
import DriverProfile from "../src/models/DriverProfile.js";
import Cab from "../src/models/Cab.js";
import Trip from "../src/models/Trip.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const authCookies = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "test_csrf_token_1234567890abcdef";
    return {
        cookies: [`${process.env.COOKIE_NAME}=${token}`, `cabpool_csrf=${csrf}`],
        csrf
    };
};

describe("Phase 3: Cab Bookings & Atomic Driver Overlap Guard", () => {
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

    it("allows only one of two simultaneous overlapping booking accepts on the same cab", async () => {
        const driver = await User.create({
            name: "Cab Driver",
            email: "driver@gmail.com",
            passwordHash: "hash",
            age: 32,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const rider1 = await User.create({
            name: "Rider One",
            email: "r1@gmail.com",
            passwordHash: "hash",
            age: 22,
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const rider2 = await User.create({
            name: "Rider Two",
            email: "r2@gmail.com",
            passwordHash: "hash",
            age: 24,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL1122334455",
            licenseDocumentKey: "docs/dl",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "APPROVED"
        });
        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01CA1111",
            vehicleModel: "Dzire",
            vehicleType: "SEDAN",
            totalSeats: 4,
            luggageCapacity: 3,
            fare: 500,
            rcDocumentKey: "docs/rc",
            verificationStatus: "APPROVED",
            isOnline: true
        });

        const start1 = new Date(Date.now() + 3600_000).toISOString();
        const end1 = new Date(Date.now() + 7200_000).toISOString();
        const start2 = new Date(Date.now() + 5400_000).toISOString();
        const end2 = new Date(Date.now() + 9000_000).toISOString();

        const r1Auth = authCookies(rider1._id);
        const r2Auth = authCookies(rider2._id);
        const dAuth = authCookies(driver._id);

        const b1Res = await request(app)
            .post("/api/bookings")
            .set("Cookie", r1Auth.cookies)
            .set("x-csrf-token", r1Auth.csrf)
            .send({
                cabId: cab._id.toString(),
                pickup: { name: "NIT Delhi", coordinates: [77.13, 28.81] },
                drop: { name: "IGI Airport", coordinates: [77.08, 28.55] },
                startsAt: start1,
                endsAt: end1,
                isShareable: false
            });
        expect(b1Res.status).toBe(StatusCodes.CREATED);

        const b2Res = await request(app)
            .post("/api/bookings")
            .set("Cookie", r2Auth.cookies)
            .set("x-csrf-token", r2Auth.csrf)
            .send({
                cabId: cab._id.toString(),
                pickup: { name: "Rohini", coordinates: [77.11, 28.74] },
                drop: { name: "Connaught Place", coordinates: [77.21, 28.63] },
                startsAt: start2,
                endsAt: end2,
                isShareable: false
            });
        expect(b2Res.status).toBe(StatusCodes.CREATED);

        const [acc1, acc2] = await Promise.all([
            request(app)
                .patch(`/api/bookings/${b1Res.body.data._id}/status`)
                .set("Cookie", dAuth.cookies)
                .set("x-csrf-token", dAuth.csrf)
                .send({ status: "ACCEPTED" }),
            request(app)
                .patch(`/api/bookings/${b2Res.body.data._id}/status`)
                .set("Cookie", dAuth.cookies)
                .set("x-csrf-token", dAuth.csrf)
                .send({ status: "ACCEPTED" })
        ]);

        const statuses = [acc1.status, acc2.status].sort();
        expect(statuses).toEqual([StatusCodes.OK, StatusCodes.CONFLICT]);
    });

    it("creates a linked shareable Trip on accept and enforces studentsOnly on server", async () => {
        const driver = await User.create({
            name: "Cab Driver 2",
            email: "driver2@gmail.com",
            passwordHash: "hash",
            age: 35,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const publicRider = await User.create({
            name: "Public Rider",
            email: "pub@gmail.com",
            passwordHash: "hash",
            age: 25,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: false
        });
        const studentRider = await User.create({
            name: "Student Rider",
            email: "stu@nitdelhi.ac.in",
            passwordHash: "hash",
            age: 20,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });

        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL9988776655",
            licenseDocumentKey: "docs/dl2",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "APPROVED"
        });
        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01CA2222",
            vehicleModel: "Innova",
            vehicleType: "SUV",
            totalSeats: 4,
            luggageCapacity: 4,
            fare: 1200,
            rcDocumentKey: "docs/rc2",
            verificationStatus: "APPROVED",
            isOnline: true
        });

        const pubAuth = authCookies(publicRider._id);
        const stuAuth = authCookies(studentRider._id);
        const dAuth = authCookies(driver._id);

        const startsAt = new Date(Date.now() + 3600_000).toISOString();
        const endsAt = new Date(Date.now() + 7200_000).toISOString();

        // Non-student cannot create studentsOnly booking
        const forbiddenRes = await request(app)
            .post("/api/bookings")
            .set("Cookie", pubAuth.cookies)
            .set("x-csrf-token", pubAuth.csrf)
            .send({
                cabId: cab._id.toString(),
                pickup: { name: "Campus", coordinates: [77.13, 28.81] },
                drop: { name: "Airport", coordinates: [77.08, 28.55] },
                startsAt,
                endsAt,
                isShareable: true,
                studentsOnly: true
            });
        expect(forbiddenRes.status).toBe(StatusCodes.FORBIDDEN);

        // Verified student creates shareable studentsOnly booking
        const bookRes = await request(app)
            .post("/api/bookings")
            .set("Cookie", stuAuth.cookies)
            .set("x-csrf-token", stuAuth.csrf)
            .send({
                cabId: cab._id.toString(),
                pickup: { name: "Campus", coordinates: [77.13, 28.81] },
                drop: { name: "Airport", coordinates: [77.08, 28.55] },
                startsAt,
                endsAt,
                isShareable: true,
                studentsOnly: true,
                seatsRequested: 1,
                luggageRequested: 1
            });
        expect(bookRes.status).toBe(StatusCodes.CREATED);

        const acceptRes = await request(app)
            .patch(`/api/bookings/${bookRes.body.data._id}/status`)
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({ status: "ACCEPTED" });
        expect(acceptRes.status).toBe(StatusCodes.OK);
        expect(acceptRes.body.data.tripId).toBeTruthy();

        const trip = await Trip.findById(acceptRes.body.data.tripId);
        expect(trip.availableSeats).toBe(3);
        expect(trip.availableLuggage).toBe(3);
        expect(trip.studentsOnly).toBe(true);
        expect(trip.estimatedFare).toBe(1200);
    });

    it("lets a verified student repost an accepted private booking as studentsOnly", async () => {
        const driver = await User.create({
            name: "Cab Driver 3",
            email: "driver3@gmail.com",
            passwordHash: "hash",
            age: 35,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const student = await User.create({
            name: "Student Reposter",
            email: "repost@iitd.ac.in",
            passwordHash: "hash",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });
        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL4455667788",
            licenseDocumentKey: "docs/dl3",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "APPROVED"
        });
        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01CA3333",
            vehicleModel: "Ertiga",
            vehicleType: "SUV",
            totalSeats: 6,
            luggageCapacity: 4,
            fare: 900,
            rcDocumentKey: "docs/rc3",
            verificationStatus: "APPROVED",
            isOnline: true
        });

        const sAuth = authCookies(student._id);
        const dAuth = authCookies(driver._id);

        const bookRes = await request(app)
            .post("/api/bookings")
            .set("Cookie", sAuth.cookies)
            .set("x-csrf-token", sAuth.csrf)
            .send({
                cabId: cab._id.toString(),
                pickup: { name: "IIT Delhi", coordinates: [77.19, 28.54] },
                drop: { name: "IGI Airport", coordinates: [77.08, 28.55] },
                startsAt: new Date(Date.now() + 3600_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString(),
                isShareable: false
            });
        expect(bookRes.status).toBe(StatusCodes.CREATED);

        await request(app)
            .patch(`/api/bookings/${bookRes.body.data._id}/status`)
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({ status: "ACCEPTED" });

        const shareRes = await request(app)
            .post(`/api/bookings/${bookRes.body.data._id}/share`)
            .set("Cookie", sAuth.cookies)
            .set("x-csrf-token", sAuth.csrf)
            .send({ studentsOnly: true });

        expect(shareRes.status).toBe(StatusCodes.CREATED);
        expect(shareRes.body.data.trip.studentsOnly).toBe(true);
        expect(shareRes.body.data.trip.availableSeats).toBe(5);
    });
});
