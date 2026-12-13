import { z } from "zod";

export const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    password: z.string().min(8).max(72),
    age: z.coerce.number().int().min(18).max(100),
    gender: z.enum([
        "MALE",
        "FEMALE",
        "OTHER",
        "PREFER_NOT_TO_SAY"
    ]).optional(),
    role: z.enum(["RIDER", "DRIVER"]).optional().default("RIDER"),
    phone: z.string().trim().regex(/^[0-9]{10,15}$/, "Enter a 10-15 digit phone number").optional(),
    licenseNumber: z.string().trim().min(5).max(30).regex(/^[A-Za-z0-9 -]+$/).optional(),
    licenseDocumentKey: z.string().trim().min(3).max(300).optional(),
    licenseExpiryDate: z.coerce.date().optional()
}).superRefine((data, ctx) => {
    if (data.role === "DRIVER") {
        if (!data.phone) {
            ctx.addIssue({ code: "custom", path: ["phone"], message: "Phone number is required for drivers" });
        }
        if (!data.licenseNumber) {
            ctx.addIssue({ code: "custom", path: ["licenseNumber"], message: "Licence number is required for drivers" });
        }
        if (!data.licenseDocumentKey) {
            ctx.addIssue({ code: "custom", path: ["licenseDocumentKey"], message: "Licence document is required for drivers" });
        }
        if (!data.licenseExpiryDate || data.licenseExpiryDate <= new Date()) {
            ctx.addIssue({ code: "custom", path: ["licenseExpiryDate"], message: "Valid future licence expiry date is required for drivers" });
        }
    }
});

export const verifyEmailSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    otp: z.string().regex(/^[0-9]{6}$/)
});

export const loginSchema = z.object({
    identifier: z.string().trim().min(3).max(120).optional(),
    email: z.string().trim().email().transform(value => value.toLowerCase()).optional(),
    password: z.string().min(1).max(72)
}).refine(
    data => Boolean(data.identifier || data.email),
    { message: "Email or phone number is required", path: ["identifier"] }
);

export const resendOtpSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase())
});
