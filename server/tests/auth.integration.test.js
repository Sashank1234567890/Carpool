import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import { StatusCodes } from "http-status-codes";

const sentEmails = [];

vi.mock("../src/services/email.service.js", () => ({
    default: vi.fn(async (payload) => {
        sentEmails.push(payload);
    })
}));

import app from "../src/app.js";
import User from "../src/models/User.js";
import Otp from "../src/models/Otp.js";
import Trip from "../src/models/Trip.js";
import DriverProfile from "../src/models/DriverProfile.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const extractOtp = () => {
    const last = sentEmails[sentEmails.length - 1];
    const match = last?.text?.match(/\b(\d{6})\b/);
    return match ? match[1] : null;
};

describe("Phase 1: Auth, OTP, Student Badge, CSRF & Account Deletion", () => {
    beforeAll(async () => {
        process.env.JWT_SECRET = "test_secret_key_for_cabpool_32_chars";
        process.env.COLLEGE_EMAIL_DOMAIN = "nitdelhi.ac.in";
        process.env.COOKIE_NAME = "cabpool_token";
        await setupTestDb();
    }, 60000);

    afterAll(async () => {
        await teardownTestDb();
    });

    beforeEach(async () => {
        sentEmails.length = 0;
        await clearTestDb();
    });

    it("rejects signup under 18 and grants student badge only for college domain", async () => {
        const underage = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Young User",
                email: "young@gmail.com",
                password: "Password123!",
                age: 17
            });
        expect(underage.status).toBe(StatusCodes.BAD_REQUEST);

        const publicSignup = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Public Rider",
                email: "rider@gmail.com",
                password: "Password123!",
                age: 22
            });
        expect(publicSignup.status).toBe(StatusCodes.CREATED);

        const studentSignup = await request(app)
            .post("/api/auth/register")
            .send({
                name: "NIT Student",
                email: "student@nitdelhi.ac.in",
                password: "Password123!",
                age: 20
            });
        expect(studentSignup.status).toBe(StatusCodes.CREATED);

        const publicUser = await User.findOne({ email: "rider@gmail.com" });
        const studentUser = await User.findOne({ email: "student@nitdelhi.ac.in" });

        expect(publicUser.isVerifiedStudent).toBe(false);
        expect(studentUser.isVerifiedStudent).toBe(true);
        expect(studentUser.studentDomain).toBe("nitdelhi.ac.in");
    });

    it("fails on wrong, expired, and over-attempted OTPs", async () => {
        await request(app)
            .post("/api/auth/register")
            .send({
                name: "OTP Tester",
                email: "otp@gmail.com",
                password: "Password123!",
                age: 21
            });

        // 5 wrong attempts exhaust the OTP
        for (let i = 0; i < 5; i++) {
            const res = await request(app)
                .post("/api/auth/verify-email")
                .send({ email: "otp@gmail.com", otp: "000000" });
            expect(res.status).toBe(StatusCodes.BAD_REQUEST);
        }

        // Even the real OTP fails after 5 attempts
        const realOtp = extractOtp();
        const overAttempted = await request(app)
            .post("/api/auth/verify-email")
            .send({ email: "otp@gmail.com", otp: realOtp });
        expect(overAttempted.status).toBe(StatusCodes.BAD_REQUEST);

        // Resend and expire it
        await request(app)
            .post("/api/auth/resend-otp")
            .send({ email: "otp@gmail.com" });
        const freshOtp = extractOtp();
        await Otp.updateOne(
            { target: "otp@gmail.com" },
            { $set: { expiresAt: new Date(Date.now() - 1000) } }
        );

        const expiredRes = await request(app)
            .post("/api/auth/verify-email")
            .send({ email: "otp@gmail.com", otp: freshOtp });
        expect(expiredRes.status).toBe(StatusCodes.BAD_REQUEST);
    });

    it("enforces CSRF, blocks suspended users immediately, and deletes account PII", async () => {
        await request(app)
            .post("/api/auth/register")
            .send({
                name: "Active Rider",
                email: "active@nitdelhi.ac.in",
                password: "Password123!",
                age: 21
            });

        const otp = extractOtp();
        const verifyRes = await request(app)
            .post("/api/auth/verify-email")
            .send({ email: "active@nitdelhi.ac.in", otp });
        expect(verifyRes.status).toBe(StatusCodes.OK);

        const loginRes = await request(app)
            .post("/api/auth/login")
            .send({ email: "active@nitdelhi.ac.in", password: "Password123!" });
        expect(loginRes.status).toBe(StatusCodes.OK);
        expect(loginRes.body.user.isVerifiedStudent).toBe(true);

        const cookies = loginRes.headers["set-cookie"];
        const csrfToken = loginRes.body.csrfToken;
        expect(csrfToken).toBeTruthy();

        const meRes = await request(app)
            .get("/api/auth/me")
            .set("Cookie", cookies);
        expect(meRes.status).toBe(StatusCodes.OK);

        // Suspended user loses access immediately even with valid cookie
        await User.updateOne(
            { email: "active@nitdelhi.ac.in" },
            { $set: { suspendedAt: new Date() } }
        );
        const suspendedMe = await request(app)
            .get("/api/auth/me")
            .set("Cookie", cookies);
        expect(suspendedMe.status).toBe(StatusCodes.UNAUTHORIZED);

        // Unsuspend and test CSRF + DELETE /api/auth/me
        await User.updateOne(
            { email: "active@nitdelhi.ac.in" },
            { $set: { suspendedAt: null } }
        );
        const user = await User.findOne({ email: "active@nitdelhi.ac.in" });
        await Trip.create({
            ownerId: user._id,
            pickup: { name: "Campus", location: { type: "Point", coordinates: [77.1, 28.8] } },
            destination: { name: "Airport", location: { type: "Point", coordinates: [77.08, 28.55] } },
            startsAt: new Date(Date.now() + 3600_000),
            endsAt: new Date(Date.now() + 7200_000),
            totalSeats: 4,
            maxBookableSeats: 3,
            availableSeats: 3,
            estimatedFare: 800
        });

        // Missing CSRF header -> 403
        const noCsrf = await request(app)
            .delete("/api/auth/me")
            .set("Cookie", cookies);
        expect(noCsrf.status).toBe(StatusCodes.FORBIDDEN);

        // With CSRF header -> 200, PII cleared, future trip cancelled
        const delRes = await request(app)
            .delete("/api/auth/me")
            .set("Cookie", cookies)
            .set("x-csrf-token", csrfToken);
        expect(delRes.status).toBe(StatusCodes.OK);

        const deletedUser = await User.findById(user._id);
        expect(deletedUser.isDeleted).toBe(true);
        expect(deletedUser.name).toBe("Deleted User");

        const cancelledTrip = await Trip.findOne({ ownerId: user._id });
        expect(cancelledTrip.status).toBe("CANCELLED");
    });

    it("blocks driver login until admin approves their DriverProfile and requires phone for drivers", async () => {
        const noPhoneDriver = await request(app)
            .post("/api/auth/register")
            .send({
                name: "No Phone Driver",
                email: "nophonedriver@gmail.com",
                password: "Password123!",
                age: 29,
                role: "DRIVER",
                licenseNumber: "DL01202500010",
                licenseDocumentKey: "docs/dl-nophone",
                licenseExpiryDate: new Date(Date.now() + 86400_000 * 365).toISOString()
            });
        expect(noPhoneDriver.status).toBe(StatusCodes.BAD_REQUEST);

        const regRes = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Pending Driver",
                email: "pdriver@gmail.com",
                phone: "9898989898",
                password: "Password123!",
                age: 29,
                role: "DRIVER",
                licenseNumber: "DL01202500011",
                licenseDocumentKey: "docs/dl-pending",
                licenseExpiryDate: new Date(Date.now() + 86400_000 * 365).toISOString()
            });
        expect(regRes.status).toBe(StatusCodes.CREATED);

        const otp = extractOtp();
        await request(app)
            .post("/api/auth/verify-email")
            .send({ email: "pdriver@gmail.com", otp });

        // Unapproved driver cannot log in
        const blockedLogin = await request(app)
            .post("/api/auth/login")
            .send({ email: "pdriver@gmail.com", password: "Password123!" });
        expect(blockedLogin.status).toBe(StatusCodes.FORBIDDEN);

        // Once admin approves DriverProfile, login succeeds
        const driverUser = await User.findOne({ email: "pdriver@gmail.com" });
        await DriverProfile.updateOne(
            { userId: driverUser._id },
            { $set: { verificationStatus: "APPROVED" } }
        );

        const okLogin = await request(app)
            .post("/api/auth/login")
            .send({ email: "pdriver@gmail.com", password: "Password123!" });
        expect(okLogin.status).toBe(StatusCodes.OK);
    });

    it("allows login with either email or phone number", async () => {
        await request(app)
            .post("/api/auth/register")
            .send({
                name: "Phone User",
                email: "phoneuser@gmail.com",
                phone: "9876543210",
                password: "Password123!",
                age: 22
            });

        const otp = extractOtp();
        await request(app)
            .post("/api/auth/verify-email")
            .send({ email: "phoneuser@gmail.com", otp });

        const phoneLogin = await request(app)
            .post("/api/auth/login")
            .send({ identifier: "9876543210", password: "Password123!" });
        expect(phoneLogin.status).toBe(StatusCodes.OK);
        expect(phoneLogin.body.user.email).toBe("phoneuser@gmail.com");
    });
});
