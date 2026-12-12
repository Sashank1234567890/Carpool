import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("CabPool API", () => {
    it("returns a healthy response", async () => {
        const response = await request(app).get("/api/health");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Server is healthy");
    });

    it("returns the API root response", async () => {
        const response = await request(app).get("/");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
    });

    it("protects the current-user endpoint", async () => {
        const response = await request(app).get("/api/auth/me");

        expect(response.status).toBe(401);
    });
});
