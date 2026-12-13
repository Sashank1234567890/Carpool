import { Router } from "express";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import {
    requestCollegeOtpSchema,
    verifyCollegeOtpSchema,
    submitStudentVerificationSchema,
    requestCollegeOtp,
    verifyCollegeOtp,
    submitStudentVerification,
    getMyStudentVerification
} from "../services/student-verification.service.js";

const router = Router();
router.use(protect);

router.get("/me", async (req, res, next) => {
    try {
        const doc = await getMyStudentVerification(req.user._id);
        res.json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
});

router.post("/request-otp", async (req, res, next) => {
    try {
        const data = requestCollegeOtpSchema.parse(req.body);
        const result = await requestCollegeOtp(req.user, data);
        res.json({
            success: true,
            message: "Verification OTP sent to your college email",
            data: result
        });
    } catch (error) {
        next(error);
    }
});

router.post("/verify-otp", async (req, res, next) => {
    try {
        const data = verifyCollegeOtpSchema.parse(req.body);
        const result = await verifyCollegeOtp(req.user, data);
        res.json({
            success: true,
            message: result.autoVerified
                ? "Student badge verified automatically"
                : "College email verified; submitted for admin review",
            data: result
        });
    } catch (error) {
        next(error);
    }
});

router.post("/", async (req, res, next) => {
    try {
        const data = submitStudentVerificationSchema.parse(req.body);
        const doc = await submitStudentVerification(req.user, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Student verification submitted for admin review",
            data: doc
        });
    } catch (error) {
        next(error);
    }
});

export default router;
