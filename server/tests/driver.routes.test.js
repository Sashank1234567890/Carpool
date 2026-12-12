import { describe, it, expect } from "vitest";
import request from "supertest";
import { StatusCodes } from "http-status-codes";
import app from "../src/app.js";

describe("Driver API authentication", () => {
    it("rejects unauthenticated driver application requests", async () => {
        const response = await request(app)
            .post("/api/drivers/apply")
            .send({});

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
        expect(response.body.success).toBe(false);
    });

    it("rejects unauthenticated vehicle application requests", async () => {
        const response = await request(app)
            .post("/api/drivers/vehicles")
            .send({});

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });

    it("rejects unauthenticated verification requests", async () => {
        const response = await request(app)
            .get("/api/drivers/me");

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });
});

describe("Admin API authentication", () => {
    it("rejects unauthenticated pending application requests", async () => {
        const response = await request(app)
            .get("/api/admin/driver-verification/pending");

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });

    it("rejects unauthenticated driver review requests", async () => {
        const response = await request(app)
            .patch("/api/admin/driver-verification/drivers/000000000000000000000000/review")
            .send({ decision: "APPROVED" });

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });

    it("rejects unauthenticated vehicle review requests", async () => {
        const response = await request(app)
            .patch("/api/admin/driver-verification/vehicles/000000000000000000000000/review")
            .send({ decision: "APPROVED" });

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });
});
