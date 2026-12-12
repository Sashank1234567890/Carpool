import { describe, it, expect } from "vitest";

import {
    registerSchema,
    verifyEmailSchema,
    loginSchema,
    resendOtpSchema
} from "../src/validators/auth.validator.js";

describe("Authentication validation", () => {
    it("accepts valid registration data and normalizes email", () => {
        const result = registerSchema.safeParse({
            name: "Test User",
            email: "TEST@example.com",
            password: "password123",
            age: 21,
            gender: "MALE"
        });

        expect(result.success).toBe(true);
        expect(result.data.email).toBe("test@example.com");
    });

    it("rejects weak passwords", () => {
        expect(registerSchema.safeParse({
            name: "Test User",
            email: "test@example.com",
            password: "123"
        }).success).toBe(false);
    });

    it("rejects invalid email", () => {
        expect(registerSchema.safeParse({
            name: "Test User",
            email: "invalid",
            password: "password123"
        }).success).toBe(false);
    });

    it("rejects age below 18", () => {
        expect(registerSchema.safeParse({
            name: "Test User",
            email: "test@example.com",
            password: "password123",
            age: 17
        }).success).toBe(false);
    });

    it("accepts a six-digit OTP", () => {
        expect(verifyEmailSchema.safeParse({
            email: "test@example.com",
            otp: "123456"
        }).success).toBe(true);
    });

    it("rejects an invalid OTP", () => {
        expect(verifyEmailSchema.safeParse({
            email: "test@example.com",
            otp: "123"
        }).success).toBe(false);
    });

    it("accepts valid login data", () => {
        expect(loginSchema.safeParse({
            email: "test@example.com",
            password: "password123"
        }).success).toBe(true);
    });

    it("accepts valid resend OTP data", () => {
        expect(resendOtpSchema.safeParse({
            email: "test@example.com"
        }).success).toBe(true);
    });
});
