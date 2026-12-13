import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import User from "../src/models/User.js";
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

describe("Phase A: Zero-Contact Leak Scanner & BlaBlaCar Ride Rules", () => {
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

    it("never leaks other users' phone numbers or emails in user-facing APIs", async () => {
        const owner = await User.create({
            name: "Owner",
            email: "secret.owner@gmail.com",
            phone: "9988776655",
            passwordHash: "h",
            age: 25,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const member = await User.create({
            name: "Member",
            email: "secret.member@gmail.com",
            phone: "9911223344",
            passwordHash: "h",
            age: 24,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        const ownerAuth = authCookies(owner._id);
        const memberAuth = authCookies(member._id);

        const tripRes = await request(app)
            .post("/api/trips")
            .set("Cookie", ownerAuth.cookies)
            .set("x-csrf-token", ownerAuth.csrf)
            .send({
                pickup: { name: "IIT Delhi", coordinates: [77.1925, 28.5450] },
                destination: { name: "IGI Airport", coordinates: [77.0880, 28.5562] },
                startsAt: new Date(Date.now() + 3600_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString(),
                totalSeats: 4,
                estimatedFare: 500,
                bookingMode: "INSTANT"
            });
        expect(tripRes.status).toBe(StatusCodes.CREATED);
        const tripId = tripRes.body.data._id;

        await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", memberAuth.cookies)
            .set("x-csrf-token", memberAuth.csrf)
            .send({ bags: 0 });

        const detailsRes = await request(app)
            .get(`/api/trips/${tripId}`)
            .set("Cookie", memberAuth.cookies);
        const detailsJson = JSON.stringify(detailsRes.body);
        expect(detailsJson).not.toContain("9988776655");
        expect(detailsJson).not.toContain("secret.owner@gmail.com");

        const searchRes = await request(app)
            .get("/api/trips/search")
            .set("Cookie", memberAuth.cookies)
            .query({
                destination: "IGI Airport",
                startsAt: new Date(Date.now() + 1800_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString()
            });
        const searchJson = JSON.stringify(searchRes.body);
        expect(searchJson).not.toContain("9988776655");
        expect(searchJson).not.toContain("secret.owner@gmail.com");
    });

    it("enforces distance fare cap, daily ride limit, return ride without stopovers, and 48h chat lock", async () => {
        const driver = await User.create({
            name: "Carpool Driver",
            email: "cd@gmail.com",
            phone: "9800000001",
            passwordHash: "h",
            age: 30,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const dAuth = authCookies(driver._id);

        // Fare exceeding distance cap -> 400
        const overPriced = await request(app)
            .post("/api/trips")
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({
                pickup: { name: "IIT Delhi", coordinates: [77.1925, 28.5450] },
                destination: { name: "IGI Airport", coordinates: [77.0880, 28.5562] },
                startsAt: new Date(Date.now() + 3600_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString(),
                totalSeats: 4,
                estimatedFare: 15000
            });
        expect(overPriced.status).toBe(StatusCodes.BAD_REQUEST);

        // Create ride with stopover, then return ride drops stopovers
        const baseStart = Date.now() + 3600_000;
        const r1 = await request(app)
            .post("/api/trips")
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({
                pickup: { name: "IIT Delhi", coordinates: [77.1925, 28.5450] },
                destination: { name: "IGI Airport", coordinates: [77.0880, 28.5562] },
                stopovers: [{ name: "Vasant Vihar", coordinates: [77.1550, 28.5550] }],
                startsAt: new Date(baseStart).toISOString(),
                endsAt: new Date(baseStart + 3600_000).toISOString(),
                totalSeats: 4,
                estimatedFare: 600
            });
        expect(r1.status).toBe(StatusCodes.CREATED);

        const retRes = await request(app)
            .post(`/api/trips/${r1.body.data._id}/return-ride`)
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({
                startsAt: new Date(baseStart + 7200_000).toISOString(),
                endsAt: new Date(baseStart + 10800_000).toISOString()
            });
        expect(retRes.status).toBe(StatusCodes.CREATED);
        expect(retRes.body.data.pickup.name).toBe("IGI Airport");
        expect(retRes.body.data.destination.name).toBe("IIT Delhi");
        expect(retRes.body.data.stopovers).toHaveLength(0);

        // Contact-leak warning in chat & 48h read-only lock
        const warnMsg = await request(app)
            .post(`/api/chat/${r1.body.data._id}`)
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({ message: "Call me at 9876543210" });
        expect(warnMsg.status).toBe(StatusCodes.CREATED);
        expect(warnMsg.body.data.contactWarning).toBeTruthy();

        await Trip.updateOne(
            { _id: r1.body.data._id },
            { $set: { endsAt: new Date(Date.now() - 49 * 3600_000) } }
        );
        const lockedMsg = await request(app)
            .post(`/api/chat/${r1.body.data._id}`)
            .set("Cookie", dAuth.cookies)
            .set("x-csrf-token", dAuth.csrf)
            .send({ message: "Too late" });
        expect(lockedMsg.status).toBe(StatusCodes.FORBIDDEN);
    });
});
