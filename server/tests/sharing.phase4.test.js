import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import User from "../src/models/User.js";
import Trip from "../src/models/Trip.js";
import Notification from "../src/models/Notification.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const authCookies = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "test_csrf_token_1234567890abcdef";
    return {
        cookies: [`${process.env.COOKIE_NAME}=${token}`, `cabpool_csrf=${csrf}`],
        csrf
    };
};

describe("Phase 4: Sharing, Concurrency Last-Seat Lock, Leave & Cancel", () => {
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

    it("allows exactly one of two simultaneous accepts for the last seat", async () => {
        const owner = await User.create({
            name: "Owner",
            email: "owner@nitdelhi.ac.in",
            passwordHash: "h",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });
        const r1 = await User.create({
            name: "Rider 1",
            email: "r1@nitdelhi.ac.in",
            passwordHash: "h",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });
        const r2 = await User.create({
            name: "Rider 2",
            email: "r2@nitdelhi.ac.in",
            passwordHash: "h",
            age: 22,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });

        const ownerAuth = authCookies(owner._id);
        const r1Auth = authCookies(r1._id);
        const r2Auth = authCookies(r2._id);

        const tripRes = await request(app)
            .post("/api/trips")
            .set("Cookie", ownerAuth.cookies)
            .set("x-csrf-token", ownerAuth.csrf)
            .send({
                pickup: { name: "Campus", coordinates: [77.13, 28.81] },
                destination: { name: "IGI Airport", coordinates: [77.08, 28.55] },
                startsAt: new Date(Date.now() + 3600_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString(),
                totalSeats: 2,
                luggageCapacity: 2,
                estimatedFare: 800,
                studentsOnly: true
            });
        expect(tripRes.status).toBe(StatusCodes.CREATED);
        const tripId = tripRes.body.data._id;

        const j1 = await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", r1Auth.cookies)
            .set("x-csrf-token", r1Auth.csrf)
            .send({ bags: 1 });
        const j2 = await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", r2Auth.cookies)
            .set("x-csrf-token", r2Auth.csrf)
            .send({ bags: 1 });

        expect(j1.status).toBe(StatusCodes.CREATED);
        expect(j2.status).toBe(StatusCodes.CREATED);

        const [a1, a2] = await Promise.all([
            request(app)
                .post(`/api/requests/${j1.body.data._id}/accept`)
                .set("Cookie", ownerAuth.cookies)
                .set("x-csrf-token", ownerAuth.csrf),
            request(app)
                .post(`/api/requests/${j2.body.data._id}/accept`)
                .set("Cookie", ownerAuth.cookies)
                .set("x-csrf-token", ownerAuth.csrf)
        ]);

        const statuses = [a1.status, a2.status].sort();
        expect(statuses).toEqual([StatusCodes.OK, StatusCodes.CONFLICT]);

        const updatedTrip = await Trip.findById(tripId);
        expect(updatedTrip.availableSeats).toBe(0);
        expect(updatedTrip.status).toBe("FULL");
        expect(updatedTrip.memberIds).toHaveLength(2);
    });

    it("updates seats & notifies on leave and cancel, and blocks non-students from studentsOnly", async () => {
        const owner = await User.create({
            name: "Student Owner",
            email: "so@nitdelhi.ac.in",
            passwordHash: "h",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });
        const studentMember = await User.create({
            name: "Student Member",
            email: "sm@nitdelhi.ac.in",
            passwordHash: "h",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });
        const pendingStudent = await User.create({
            name: "Pending Student",
            email: "ps@nitdelhi.ac.in",
            passwordHash: "h",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: true
        });
        const publicUser = await User.create({
            name: "Public User",
            email: "pub@gmail.com",
            passwordHash: "h",
            age: 25,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: false
        });

        const ownerAuth = authCookies(owner._id);
        const smAuth = authCookies(studentMember._id);
        const psAuth = authCookies(pendingStudent._id);
        const pubAuth = authCookies(publicUser._id);

        const tripRes = await request(app)
            .post("/api/trips")
            .set("Cookie", ownerAuth.cookies)
            .set("x-csrf-token", ownerAuth.csrf)
            .send({
                pickup: { name: "Campus", coordinates: [77.13, 28.81] },
                destination: { name: "Railway Station", coordinates: [77.22, 28.64] },
                startsAt: new Date(Date.now() + 3600_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString(),
                totalSeats: 2,
                luggageCapacity: 2,
                estimatedFare: 500,
                studentsOnly: true
            });
        const tripId = tripRes.body.data._id;

        // Non-student blocked from joining
        const pubJoin = await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", pubAuth.cookies)
            .set("x-csrf-token", pubAuth.csrf)
            .send({ bags: 0 });
        expect(pubJoin.status).toBe(StatusCodes.FORBIDDEN);

        // Student joins and gets accepted -> trip becomes FULL
        const smJoin = await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", smAuth.cookies)
            .set("x-csrf-token", smAuth.csrf)
            .send({ bags: 1 });
        await request(app)
            .post(`/api/requests/${smJoin.body.data._id}/accept`)
            .set("Cookie", ownerAuth.cookies)
            .set("x-csrf-token", ownerAuth.csrf);

        // Student leaves -> trip reopens to OPEN, seat freed, owner notified
        const leaveRes = await request(app)
            .post(`/api/trips/${tripId}/leave`)
            .set("Cookie", smAuth.cookies)
            .set("x-csrf-token", smAuth.csrf);
        expect(leaveRes.status).toBe(StatusCodes.OK);

        const reopened = await Trip.findById(tripId);
        expect(reopened.status).toBe("OPEN");
        expect(reopened.availableSeats).toBe(1);
        expect(reopened.availableLuggage).toBe(2);

        const ownerNotifs = await Notification.find({ userId: owner._id, type: "TRIP", title: "Member Left Trip" });
        expect(ownerNotifs.length).toBeGreaterThanOrEqual(1);

        // Pending student joins, then owner cancels -> pending requester notified
        await request(app)
            .post(`/api/trips/${tripId}/join`)
            .set("Cookie", psAuth.cookies)
            .set("x-csrf-token", psAuth.csrf)
            .send({ bags: 0 });

        const cancelRes = await request(app)
            .post(`/api/trips/${tripId}/cancel`)
            .set("Cookie", ownerAuth.cookies)
            .set("x-csrf-token", ownerAuth.csrf);
        expect(cancelRes.status).toBe(StatusCodes.OK);

        const cancelNotif = await Notification.findOne({ userId: pendingStudent._id, type: "TRIP", title: "Trip Cancelled" });
        expect(cancelNotif).toBeTruthy();

        // Non-student searching with ?studentsOnly=false should succeed (not coerce "false" -> true)
        const searchRes = await request(app)
            .get("/api/trips/search")
            .set("Cookie", pubAuth.cookies)
            .query({
                destination: "Airport",
                startsAt: new Date(Date.now() + 1800_000).toISOString(),
                endsAt: new Date(Date.now() + 7200_000).toISOString(),
                studentsOnly: "false"
            });
        expect(searchRes.status).toBe(StatusCodes.OK);
    });
});
