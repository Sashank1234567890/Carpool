import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

const sentEmails = [];

vi.mock("../src/services/email.service.js", () => ({
    default: vi.fn(async (payload) => {
        sentEmails.push(payload);
    })
}));

import app from "../src/app.js";
import User from "../src/models/User.js";
import { setupTestDb, clearTestDb, teardownTestDb } from "./helpers/testDb.js";

const authCookies = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, { expiresIn: "1d" });
    const csrf = "test_csrf_token_1234567890abcdef";
    return {
        cookies: [`${process.env.COOKIE_NAME}=${token}`, `cabpool_csrf=${csrf}`],
        csrf
    };
};

const lastOtp = () => {
    const last = sentEmails[sentEmails.length - 1];
    const match = last?.text?.match(/\b(\d{6})\b/);
    return match ? match[1] : null;
};

describe("India Multi-College Student Verification (OTP + Admin Trust Domain)", () => {
    beforeAll(async () => {
        process.env.JWT_SECRET = "test_secret_key_for_cabpool_32_chars";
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

    it("auto-verifies Indian .ac.in/.edu.in colleges via OTP without hardcoding one college", async () => {
        const rider = await User.create({
            name: "IITB Student",
            email: "personal@gmail.com",
            passwordHash: "h",
            age: 20,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: false
        });
        const riderAuth = authCookies(rider._id);

        const reqOtp = await request(app)
            .post("/api/student-verification/request-otp")
            .set("Cookie", riderAuth.cookies)
            .set("x-csrf-token", riderAuth.csrf)
            .send({
                collegeName: "IIT Bombay",
                collegeEmail: "aarav@iitb.ac.in"
            });
        expect(reqOtp.status).toBe(StatusCodes.OK);
        expect(reqOtp.body.data.autoEligible).toBe(true);

        const otp = lastOtp();
        const verifyRes = await request(app)
            .post("/api/student-verification/verify-otp")
            .set("Cookie", riderAuth.cookies)
            .set("x-csrf-token", riderAuth.csrf)
            .send({
                collegeName: "IIT Bombay",
                collegeEmail: "aarav@iitb.ac.in",
                otp
            });
        expect(verifyRes.status).toBe(StatusCodes.OK);
        expect(verifyRes.body.data.autoVerified).toBe(true);

        const updated = await User.findById(rider._id);
        expect(updated.isVerifiedStudent).toBe(true);
        expect(updated.studentDomain).toBe("iitb.ac.in");
    });

    it("falls back to admin review for custom domains and auto-trusts future students if trustDomain=true", async () => {
        const rider1 = await User.create({
            name: "Custom College Student 1",
            email: "s1@gmail.com",
            passwordHash: "h",
            age: 20,
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const rider2 = await User.create({
            name: "Custom College Student 2",
            email: "s2@gmail.com",
            passwordHash: "h",
            age: 21,
            roles: ["RIDER"],
            isEmailVerified: true
        });
        const admin = await User.create({
            name: "Admin",
            email: "admin@cabpool.local",
            passwordHash: "h",
            age: 30,
            roles: ["ADMIN"],
            isEmailVerified: true
        });

        const r1Auth = authCookies(rider1._id);
        const r2Auth = authCookies(rider2._id);
        const adminAuth = authCookies(admin._id);

        const submitRes = await request(app)
            .post("/api/student-verification")
            .set("Cookie", r1Auth.cookies)
            .set("x-csrf-token", r1Auth.csrf)
            .send({
                collegeName: "New Indian Institute",
                collegeEmail: "ananya@newindiancollege.org",
                documentKey: "docs/id-card-1"
            });
        expect(submitRes.status).toBe(StatusCodes.CREATED);

        // Admin approves and trusts the domain for future Indian students
        const reviewRes = await request(app)
            .patch(`/api/admin/student-verification/${submitRes.body.data._id}/review`)
            .set("Cookie", adminAuth.cookies)
            .set("x-csrf-token", adminAuth.csrf)
            .send({ decision: "VERIFIED", trustDomain: true });
        expect(reviewRes.status).toBe(StatusCodes.OK);

        // Second student from same college now auto-verifies via OTP!
        const reqOtp2 = await request(app)
            .post("/api/student-verification/request-otp")
            .set("Cookie", r2Auth.cookies)
            .set("x-csrf-token", r2Auth.csrf)
            .send({
                collegeName: "New Indian Institute",
                collegeEmail: "rohan@newindiancollege.org"
            });
        expect(reqOtp2.body.data.autoEligible).toBe(true);

        const verify2 = await request(app)
            .post("/api/student-verification/verify-otp")
            .set("Cookie", r2Auth.cookies)
            .set("x-csrf-token", r2Auth.csrf)
            .send({
                collegeName: "New Indian Institute",
                collegeEmail: "rohan@newindiancollege.org",
                otp: lastOtp()
            });
        expect(verify2.status).toBe(StatusCodes.OK);
        expect(verify2.body.data.autoVerified).toBe(true);
    });
});
