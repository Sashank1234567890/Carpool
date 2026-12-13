import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import User from "../src/models/User.js";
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

describe("Cab Details & Driver/Rider Ratings", () => {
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

    it("returns cab & driver details and updates ratingAverage after completed booking", async () => {
        const driver = await User.create({
            name: "Rated Driver",
            email: "rdriver@gmail.com",
            passwordHash: "h",
            age: 33,
            phone: "9811110000",
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const rider = await User.create({
            name: "Happy Rider",
            email: "hrider@gmail.com",
            passwordHash: "h",
            age: 22,
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01RT1111",
            vehicleModel: "Honda City",
            vehicleType: "SEDAN",
            totalSeats: 4,
            luggageCapacity: 3,
            fare: 750,
            areaName: "Connaught Place",
            rcDocumentKey: "docs/rc-secret",
            verificationStatus: "APPROVED",
            isOnline: true,
            location: { type: "Point", coordinates: [77.2167, 28.6315] }
        });

        const booking = await Booking.create({
            cabId: cab._id,
            driverId: driver._id,
            riderId: rider._id,
            pickup: { name: "CP", location: { type: "Point", coordinates: [77.21, 28.63] } },
            drop: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            estimatedFare: 750,
            status: "ACCEPTED"
        });

        const rAuth = authCookies(rider._id);

        // Cannot rate before ride is COMPLETED
        const earlyRate = await request(app)
            .post("/api/ratings")
            .set("Cookie", rAuth.cookies)
            .set("x-csrf-token", rAuth.csrf)
            .send({ bookingId: booking._id.toString(), reviewedUserId: driver._id.toString(), rating: 5 });
        expect(earlyRate.status).toBe(StatusCodes.FORBIDDEN);

        // Mark booking COMPLETED -> rating succeeds and updates User.ratingAverage
        await Booking.updateOne({ _id: booking._id }, { $set: { status: "COMPLETED" } });

        const okRate = await request(app)
            .post("/api/ratings")
            .set("Cookie", rAuth.cookies)
            .set("x-csrf-token", rAuth.csrf)
            .send({
                bookingId: booking._id.toString(),
                reviewedUserId: driver._id.toString(),
                rating: 5,
                comment: "Clean cab and polite driver"
            });
        expect(okRate.status).toBe(StatusCodes.CREATED);

        // Cab details endpoint shows updated driver rating & review, no private docs
        const detailsRes = await request(app)
            .get(`/api/drivers/cabs/${cab._id}`)
            .set("Cookie", rAuth.cookies);
        expect(detailsRes.status).toBe(StatusCodes.OK);
        expect(detailsRes.body.data.driver.ratingAverage).toBe(5);
        expect(detailsRes.body.data.driver.ratingCount).toBe(1);
        expect(detailsRes.body.data.reviews).toHaveLength(1);
        expect(detailsRes.body.data.cab.rcDocumentKey).toBeUndefined();
    });
});
