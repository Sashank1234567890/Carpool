import { Router } from "express";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import {
    submitStudentVerificationSchema,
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
