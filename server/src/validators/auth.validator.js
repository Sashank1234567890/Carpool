import { z } from "zod";

export const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    password: z.string().min(8).max(72),
    age: z.coerce.number().int().min(18).max(100).optional(),
    gender: z.enum([
        "MALE",
        "FEMALE",
        "OTHER",
        "PREFER_NOT_TO_SAY"
    ]).optional()
});

export const verifyEmailSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    otp: z.string().regex(/^[0-9]{6}$/)
});

export const loginSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    password: z.string().min(1).max(72)
});

export const resendOtpSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase())
});
