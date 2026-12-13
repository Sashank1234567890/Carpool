import http from "http";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { io as ioc } from "socket.io-client";
import { StatusCodes } from "http-status-codes";

import app from "../src/app.js";
import { attachSockets } from "../src/sockets/index.js";
import User from "../src/models/User.js";
import DriverProfile from "../src/models/DriverProfile.js";
import Cab from "../src/models/Cab.js";
import Booking from "../src/models/Booking.js";
import Trip from "../src/models/Trip.js";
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

describe("Phase 5: Maps, 2dsphere Nearby & Live Location Privacy", () => {
    let httpServer;
    let port;

    beforeAll(async () => {
        process.env.JWT_SECRET = "test_secret_key_for_cabpool_32_chars";
        process.env.COOKIE_NAME = "cabpool_token";
        await setupTestDb();
        await Cab.syncIndexes();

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

    it("returns approximate 2dsphere nearby cabs and restricts exact live location to authorized users", async () => {
        const driver = await User.create({
            name: "Live Driver",
            email: "ld@gmail.com",
            passwordHash: "h",
            age: 30,
            roles: ["DRIVER"],
            isEmailVerified: true
        });
        const acceptedRider = await User.create({
            name: "Accepted Rider",
            email: "ar@gmail.com",
            passwordHash: "h",
            age: 22,
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const stranger = await User.create({
            name: "Stranger Rider",
            email: "sr@gmail.com",
            passwordHash: "h",
            age: 23,
            roles: ["RIDER"],
            isEmailVerified: true
        });

        await DriverProfile.create({
            userId: driver._id,
            licenseNumber: "DL01LIVE9999",
            licenseDocumentKey: "docs/dl-live",
            licenseExpiryDate: new Date(Date.now() + 86400_000 * 365),
            verificationStatus: "APPROVED"
        });

        const exactCoords = [77.131234, 28.812345];
        const cab = await Cab.create({
            driverId: driver._id,
            vehicleNumber: "DL01LV1001",
            vehicleModel: "Dzire",
            vehicleType: "SEDAN",
            totalSeats: 4,
            fare: 500,
            rcDocumentKey: "docs/rc-live",
            verificationStatus: "APPROVED",
            isOnline: true,
            location: { type: "Point", coordinates: exactCoords },
            lastLocationAt: new Date()
        });

        const booking = await Booking.create({
            cabId: cab._id,
            driverId: driver._id,
            riderId: acceptedRider._id,
            pickup: { name: "Campus", location: { type: "Point", coordinates: [77.13, 28.81] } },
            drop: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            estimatedFare: 500,
            status: "ACCEPTED"
        });

        const trip = await Trip.create({
            ownerId: acceptedRider._id,
            bookingId: booking._id,
            driverId: driver._id,
            cabId: cab._id,
            memberIds: [acceptedRider._id],
            pickup: booking.pickup,
            destination: booking.drop,
            startsAt: booking.startsAt,
            endsAt: booking.endsAt,
            totalSeats: 4,
            maxBookableSeats: 3,
            availableSeats: 3,
            estimatedFare: 500,
            status: "OPEN"
        });
        booking.tripId = trip._id;
        await booking.save();

        const strangerAuth = authCookies(stranger._id);
        const riderAuth = authCookies(acceptedRider._id);
        const driverAuth = authCookies(driver._id);

        // Nearby 2dsphere returns fuzzed coordinates & no PII
        const nearbyRes = await request(app)
            .get("/api/drivers/cabs/nearby?lng=77.131&lat=28.812&maxDistance=5000")
            .set("Cookie", strangerAuth.cookies);
        expect(nearbyRes.status).toBe(StatusCodes.OK);
        expect(nearbyRes.body.data).toHaveLength(1);
        expect(nearbyRes.body.data[0].approximateLocation.coordinates).not.toEqual(exactCoords);

        // Stranger gets 403 on exact booking location
        const strangerLoc = await request(app)
            .get(`/api/bookings/${booking._id}/location`)
            .set("Cookie", strangerAuth.cookies);
        expect(strangerLoc.status).toBe(StatusCodes.FORBIDDEN);

        // Accepted rider gets exact location
        const riderLoc = await request(app)
            .get(`/api/bookings/${booking._id}/location`)
            .set("Cookie", riderAuth.cookies);
        expect(riderLoc.status).toBe(StatusCodes.OK);
        expect(riderLoc.body.data.location.coordinates).toEqual(exactCoords);

        // Socket.IO live location privacy
        const connectClient = (cookieHeader) => new Promise((resolve, reject) => {
            const client = ioc(`http://localhost:${port}`, {
                extraHeaders: { cookie: cookieHeader },
                transports: ["websocket"]
            });
            client.on("connect", () => resolve(client));
            client.on("connect_error", reject);
        });

        const [driverSock, riderSock, strangerSock] = await Promise.all([
            connectClient(driverAuth.cookieHeader),
            connectClient(riderAuth.cookieHeader),
            connectClient(strangerAuth.cookieHeader)
        ]);

        // Stranger cannot subscribe to trip location
        const strangerSub = await new Promise((resolve) => {
            strangerSock.emit("trip:subscribe-location", { tripId: trip._id.toString() }, resolve);
        });
        expect(strangerSub.ok).toBe(false);

        // Accepted rider subscribes and receives exact live update from driver
        const riderSub = await new Promise((resolve) => {
            riderSock.emit("trip:subscribe-location", { tripId: trip._id.toString() }, resolve);
        });
        expect(riderSub.ok).toBe(true);

        const receivedPromise = new Promise((resolve) => {
            riderSock.once("cab:location", resolve);
        });

        const newCoords = [77.145678, 28.823456];
        const emitAck = await new Promise((resolve) => {
            driverSock.emit("driver:location", {
                cabId: cab._id.toString(),
                lng: newCoords[0],
                lat: newCoords[1]
            }, resolve);
        });
        expect(emitAck.ok).toBe(true);

        const livePayload = await receivedPromise;
        expect(livePayload.coordinates).toEqual(newCoords);

        driverSock.disconnect();
        riderSock.disconnect();
        strangerSock.disconnect();
    });
});
