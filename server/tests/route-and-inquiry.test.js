import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import app from "../src/app.js";
import User from "../src/models/User.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";

function authCookies(userId) {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_12345";
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "csrf_route_test_token";
    const cookieName = process.env.COOKIE_NAME || "cabpool_token";
    return {
        cookies: [`${cookieName}=${token}`, `cabpool_csrf=${csrf}`],
        csrf
    };
}

describe("Route Corridor Validation & Pre-Booking Inquiry", () => {
    beforeAll(async () => {
        await setupTestDb();
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    beforeEach(async () => {
        await clearTestDb();
    });

    it("allows pre-booking inquiry without booking, blocks off-route destinations (Delhi on Meerut->Panipat), and allows near-route joins", async () => {
        const driver = await User.create({
            name: "Driver Meerut",
            email: "driver.meerut@example.com",
            passwordHash: "hash",
            age: 30,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const rider = await User.create({
            name: "Rider Sector",
            email: "rider.sector@example.com",
            passwordHash: "hash",
            age: 24,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        const driverAuth = authCookies(driver._id);
        const riderAuth = authCookies(rider._id);

        // Driver publishes Meerut -> Panipat (Haryana) via Sonipat (does NOT pass Delhi)
        const now = Date.now();
        const tripRes = await request(app)
            .post("/api/trips")
            .set("Cookie", driverAuth.cookies)
            .set("x-csrf-token", driverAuth.csrf)
            .send({
                pickup: { name: "Meerut", coordinates: [77.7064, 28.9845] },
                destination: { name: "Panipat", coordinates: [76.9635, 29.3909] },
                stopovers: [{ name: "Sonipat", coordinates: [77.0151, 28.9931] }],
                startsAt: new Date(now + 3600_000).toISOString(),
                endsAt: new Date(now + 10800_000).toISOString(),
                totalSeats: 4,
                luggageCapacity: 4,
                estimatedFare: 800,
                maxPickupDistance: 15
            });
        expect(tripRes.status).toBe(201);
        const tripId = tripRes.body.data._id;

        // 1. Pre-booking communication WITHOUT booking
        const inqRes = await request(app)
            .post(`/api/chat/${tripId}/inquiry`)
            .set("Cookie", riderAuth.cookies)
            .set("x-csrf-token", riderAuth.csrf)
            .send({ message: "Can you pick me up from Modipuram sector near Meerut?" });
        expect(inqRes.status).toBe(201);

        // Driver replies to rider's inquiry
        const replyRes = await request(app)
            .post(`/api/chat/${tripId}/inquiry`)
            .set("Cookie", driverAuth.cookies)
            .set("x-csrf-token", driverAuth.csrf)
            .send({ message: "Yes, I can pick you up at Modipuram.", riderId: rider._id.toString() });
        expect(replyRes.status).toBe(201);

        // 2. Rider tries to book with off-route destination "Delhi" -> REJECTED
        const offRouteJoin = await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", riderAuth.cookies)
            .set("x-csrf-token", riderAuth.csrf)
            .send({
                customPickup: "Meerut",
                customPickupCoords: [77.7064, 28.9845],
                customDrop: "Delhi",
                customDropCoords: [77.2167, 28.6315]
            });
        expect(offRouteJoin.status).toBe(400);
        expect(offRouteJoin.body.message.toLowerCase()).toContain("not on the route");

        // 3. Rider near Meerut (~5 km away) going to Sonipat (along the route) -> ACCEPTED
        const validJoin = await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", riderAuth.cookies)
            .set("x-csrf-token", riderAuth.csrf)
            .send({
                customPickup: "Modipuram Sector",
                customPickupCoords: [77.7000, 29.0200],
                customDrop: "Sonipat",
                customDropCoords: [77.0151, 28.9931]
            });
        expect(validJoin.status).toBe(201);
    });
});
