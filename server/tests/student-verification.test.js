import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";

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

describe("Manual Admin Student Verification (Multi-College)", () => {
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

    it("lets any college student submit verification and lets admin approve it", async () => {
        const rider = await User.create({
            name: "DTU Student",
            email: "student@gmail.com",
            passwordHash: "h",
            age: 20,
            roles: ["RIDER"],
            isEmailVerified: true,
            isVerifiedStudent: false
        });
        const admin = await User.create({
            name: "Admin",
            email: "admin@cabpool.local",
            passwordHash: "h",
            age: 30,
            roles: ["ADMIN"],
            isEmailVerified: true
        });

        const riderAuth = authCookies(rider._id);
        const adminAuth = authCookies(admin._id);

        const submitRes = await request(app)
            .post("/api/student-verification")
            .set("Cookie", riderAuth.cookies)
            .set("x-csrf-token", riderAuth.csrf)
            .send({
                collegeName: "Delhi Technological University",
                collegeEmail: "rahul@dtu.ac.in",
                documentKey: "docs/dtu-id-card"
            });
        expect(submitRes.status).toBe(StatusCodes.CREATED);
        expect(submitRes.body.data.status).toBe("PENDING");

        // Non-admin cannot review
        const forbiddenRes = await request(app)
            .get("/api/admin/student-verification/pending")
            .set("Cookie", riderAuth.cookies);
        expect(forbiddenRes.status).toBe(StatusCodes.FORBIDDEN);

        // Admin lists pending & approves
        const pendingRes = await request(app)
            .get("/api/admin/student-verification/pending")
            .set("Cookie", adminAuth.cookies);
        expect(pendingRes.status).toBe(StatusCodes.OK);
        expect(pendingRes.body.data).toHaveLength(1);

        const reviewRes = await request(app)
            .patch(`/api/admin/student-verification/${submitRes.body.data._id}/review`)
            .set("Cookie", adminAuth.cookies)
            .set("x-csrf-token", adminAuth.csrf)
            .send({ decision: "VERIFIED" });
        expect(reviewRes.status).toBe(StatusCodes.OK);

        const updatedRider = await User.findById(rider._id);
        expect(updatedRider.isVerifiedStudent).toBe(true);
        expect(updatedRider.studentDomain).toBe("dtu.ac.in");
    });
});
