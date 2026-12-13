import http from "http";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { io as ioc } from "socket.io-client";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import { attachSockets } from "../src/sockets/index.js";
import User from "../src/models/User.js";
import Trip from "../src/models/Trip.js";
import Notification from "../src/models/Notification.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const authCookies = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "test_csrf_token_1234567890abcdef";
    return {
        cookies: [`${process.env.COOKIE_NAME}=${token}`, `cabpool_csrf=${csrf}`],
        cookieHeader: `${process.env.COOKIE_NAME}=${token}; cabpool_csrf=${csrf}`,
        csrf
    };
};

describe("Phase 6: Chat Privacy, Phone Masking, Socket Eviction, Block, Report & Admin", () => {
    let httpServer;
    let port;

    beforeAll(async () => {
        process.env.JWT_SECRET = "test_secret_key_for_cabpool_32_chars";
        process.env.COOKIE_NAME = "cabpool_token";
        await setupTestDb();

        httpServer = http.createServer(app);
        attachSockets(httpServer);
        await new Promise((resolve) => httpServer.listen(0, resolve));
        port = httpServer.address().port;
    }, 60000);

    afterAll(async () => {
        await new Promise((resolve) => httpServer.close(resolve));
        await teardownTestDb();
    });

    beforeEach(async () => {
        await clearTestDb();
    });

    it("restricts chat and phone numbers to accepted members and evicts on leave", async () => {
        const owner = await User.create({
            name: "Trip Owner",
            email: "to@gmail.com",
            passwordHash: "h",
            age: 24,
            phone: "9999900001",
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const member = await User.create({
            name: "Trip Member",
            email: "tm@gmail.com",
            passwordHash: "h",
            age: 23,
            phone: "9999900002",
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const outsider = await User.create({
            name: "Outsider",
            email: "out@gmail.com",
            passwordHash: "h",
            age: 25,
            phone: "9999900003",
            roles: ["RIDER"],
            isEmailVerified: true
        });

        const trip = await Trip.create({
            ownerId: owner._id,
            memberIds: [owner._id, member._id],
            pickup: { name: "Campus", location: { type: "Point", coordinates: [77.13, 28.81] } },
            destination: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            totalSeats: 4,
            maxBookableSeats: 3,
            bookedSeats: 2,
            availableSeats: 2,
            estimatedFare: 800,
            status: "OPEN"
        });

        const ownerAuth = authCookies(owner._id);
        const memberAuth = authCookies(member._id);
        const outsiderAuth = authCookies(outsider._id);

        // Outsider cannot read chat or see phone numbers
        const outChat = await request(app)
            .get(`/api/chat/${trip._id}`)
            .set("Cookie", outsiderAuth.cookies);
        expect(outChat.status).toBe(StatusCodes.FORBIDDEN);

        const outTrip = await request(app)
            .get(`/api/trips/${trip._id}`)
            .set("Cookie", outsiderAuth.cookies);
        expect(outTrip.status).toBe(StatusCodes.OK);
        expect(outTrip.body.data.members[0].phone).toBeUndefined();

        // Zero-contact rule: even accepted members never see each other's phone numbers or emails
        const memTrip = await request(app)
            .get(`/api/trips/${trip._id}`)
            .set("Cookie", memberAuth.cookies);
        const ownerInMembers = memTrip.body.data.members.find(m => m.id === owner._id.toString());
        expect(ownerInMembers.phone).toBeUndefined();
        expect(ownerInMembers.email).toBeUndefined();

        const sendRes = await request(app)
            .post(`/api/chat/${trip._id}`)
            .set("Cookie", memberAuth.cookies)
            .set("x-csrf-token", memberAuth.csrf)
            .send({ message: "On my way!" });
        expect(sendRes.status).toBe(StatusCodes.CREATED);

        // Connect member socket & join chat room, then leave trip -> evicted immediately
        const memberSock = await new Promise((resolve, reject) => {
            const c = ioc(`http://localhost:${port}`, {
                extraHeaders: { cookie: memberAuth.cookieHeader },
                transports: ["websocket"]
            });
            c.on("connect", () => resolve(c));
            c.on("connect_error", reject);
        });

        const joinAck = await new Promise((resolve) => {
            memberSock.emit("trip:join-chat", { tripId: trip._id.toString() }, resolve);
        });
        expect(joinAck.ok).toBe(true);

        const leaveRes = await request(app)
            .post(`/api/trips/${trip._id}/leave`)
            .set("Cookie", memberAuth.cookies)
            .set("x-csrf-token", memberAuth.csrf);
        expect(leaveRes.status).toBe(StatusCodes.OK);

        // After leaving, member cannot read chat anymore
        const afterLeaveChat = await request(app)
            .get(`/api/chat/${trip._id}`)
            .set("Cookie", memberAuth.cookies);
        expect(afterLeaveChat.status).toBe(StatusCodes.FORBIDDEN);

        // And owner's message is not delivered to evicted member's socket
        let leaked = false;
        memberSock.on("chat:message", () => { leaked = true; });
        await request(app)
            .post(`/api/chat/${trip._id}`)
            .set("Cookie", ownerAuth.cookies)
            .set("x-csrf-token", ownerAuth.csrf)
            .send({ message: "Private after leave" });
        await new Promise((r) => setTimeout(r, 150));
        expect(leaked).toBe(false);

        memberSock.disconnect();
    });

    it("flags shared trips on block, submits reports, and lets admin suspend & view stats", async () => {
        const u1 = await User.create({ name: "U1", email: "u1@gmail.com", passwordHash: "h", age: 22, roles: ["RIDER"], isEmailVerified: true });
        const u2 = await User.create({ name: "U2", email: "u2@gmail.com", passwordHash: "h", age: 22, roles: ["RIDER"], isEmailVerified: true });
        const admin = await User.create({ name: "Admin", email: "adm@gmail.com", passwordHash: "h", age: 30, roles: ["ADMIN"], isEmailVerified: true });

        const trip = await Trip.create({
            ownerId: u1._id,
            memberIds: [u1._id, u2._id],
            pickup: { name: "Campus", location: { type: "Point", coordinates: [77.13, 28.81] } },
            destination: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            totalSeats: 4,
            maxBookableSeats: 3,
            availableSeats: 2,
            estimatedFare: 600,
            status: "OPEN"
        });

        const u1Auth = authCookies(u1._id);
        const adminAuth = authCookies(admin._id);

        // Block u2 while in shared trip -> both notified
        const blockRes = await request(app)
            .post("/api/safety/block")
            .set("Cookie", u1Auth.cookies)
            .set("x-csrf-token", u1Auth.csrf)
            .send({ blockedUserId: u2._id.toString() });
        expect(blockRes.status).toBe(StatusCodes.CREATED);
        expect(blockRes.body.data.sharedTripCount).toBe(1);

        const safetyNotifs = await Notification.find({ type: "SAFETY" });
        expect(safetyNotifs).toHaveLength(2);

        // Report u2
        const repRes = await request(app)
            .post("/api/safety/report")
            .set("Cookie", u1Auth.cookies)
            .set("x-csrf-token", u1Auth.csrf)
            .send({
                reportedUserId: u2._id.toString(),
                tripId: trip._id.toString(),
                category: "HARASSMENT",
                description: "Rude behaviour during coordination"
            });
        expect(repRes.status).toBe(StatusCodes.CREATED);

        // Admin stats & suspend
        const statsRes = await request(app)
            .get("/api/admin/stats")
            .set("Cookie", adminAuth.cookies);
        expect(statsRes.status).toBe(StatusCodes.OK);
        expect(statsRes.body.data.openReports).toBe(1);

        const suspRes = await request(app)
            .post(`/api/admin/users/${u2._id}/suspend`)
            .set("Cookie", adminAuth.cookies)
            .set("x-csrf-token", adminAuth.csrf);
        expect(suspRes.status).toBe(StatusCodes.OK);

        const u2After = await User.findById(u2._id);
        expect(u2After.suspendedAt).toBeTruthy();
    });

    it("relays private in-app call offers only between accepted trip members without sharing phone numbers", async () => {
        const owner = await User.create({ name: "Owner", email: "c1@gmail.com", passwordHash: "h", age: 23, phone: "9000000011", roles: ["RIDER"], isEmailVerified: true });
        const member = await User.create({ name: "Member", email: "c2@gmail.com", passwordHash: "h", age: 23, phone: "9000000022", roles: ["RIDER"], isEmailVerified: true });
        const outsider = await User.create({ name: "Outsider", email: "c3@gmail.com", passwordHash: "h", age: 23, roles: ["RIDER"], isEmailVerified: true });

        const trip = await Trip.create({
            ownerId: owner._id,
            memberIds: [owner._id, member._id],
            pickup: { name: "Campus", location: { type: "Point", coordinates: [77.13, 28.81] } },
            destination: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            totalSeats: 4,
            maxBookableSeats: 3,
            availableSeats: 2,
            estimatedFare: 600,
            status: "OPEN"
        });

        const connectSock = (userId) => new Promise((resolve, reject) => {
            const c = ioc(`http://localhost:${port}`, {
                extraHeaders: { cookie: authCookies(userId).cookieHeader },
                transports: ["websocket"]
            });
            c.on("connect", () => resolve(c));
            c.on("connect_error", reject);
        });

        const [ownerSock, memberSock, outsiderSock] = await Promise.all([
            connectSock(owner._id),
            connectSock(member._id),
            connectSock(outsider._id)
        ]);

        // Outsider cannot ring member
        const badCall = await new Promise((resolve) => {
            outsiderSock.emit("call:offer", { tripId: trip._id.toString(), targetUserId: member._id.toString(), offer: { sdp: "x" } }, resolve);
        });
        expect(badCall.ok).toBe(false);

        // Accepted owner rings member without exposing phone
        const received = new Promise((resolve) => memberSock.once("call:offer", resolve));
        const okCall = await new Promise((resolve) => {
            ownerSock.emit("call:offer", { tripId: trip._id.toString(), targetUserId: member._id.toString(), offer: { type: "offer", sdp: "v=0" } }, resolve);
        });
        expect(okCall.ok).toBe(true);

        const payload = await received;
        expect(payload.fromName).toBe("Owner");
        expect(payload.phone).toBeUndefined();

        ownerSock.disconnect();
        memberSock.disconnect();
        outsiderSock.disconnect();
    });
});
