import express from "express";
import { rateLimit } from "express-rate-limit";
import { StatusCodes } from "http-status-codes";

import {
    register,
    verifyEmail,
    resendOtp,
    login,
    logout,
    getCsrfToken,
    getMe,
    deleteMe,
    exportMyData
} from "../controllers/auth.controller.js";

import protect from "../middleware/auth.middleware.js";

import {
    registerSchema,
    verifyEmailSchema,
    loginSchema,
    resendOtpSchema
} from "../validators/auth.validator.js";

const router = express.Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 1000 : 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many attempts. Please try again later."
    }
});

const validate = schema => (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
        return res.status(StatusCodes.BAD_REQUEST).json({
            success: false,
            message: "Invalid request data.",
            errors: result.error.issues.map(issue => ({
                field: issue.path.join("."),
                message: issue.message
            }))
        });
    }

    req.body = result.data;
    next();
};

router.get("/csrf-token", getCsrfToken);
router.post("/register", authLimiter, validate(registerSchema), register);
router.post("/verify-email", authLimiter, validate(verifyEmailSchema), verifyEmail);
router.post("/resend-otp", authLimiter, validate(resendOtpSchema), resendOtp);
router.post("/login", authLimiter, validate(loginSchema), login);
router.post("/logout", logout);
router.get("/me", protect, getMe);
router.get("/me/export", protect, exportMyData);
router.delete("/me", protect, deleteMe);

export default router;
