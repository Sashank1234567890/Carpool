import { Router } from "express";

import protect from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import {
    reviewStudentVerificationSchema,
    listPendingStudentVerifications,
    reviewStudentVerification
} from "../services/student-verification.service.js";

const router = Router();
router.use(protect, requireAdmin);

router.get("/pending", async (req, res, next) => {
    try {
        const list = await listPendingStudentVerifications();
        res.json({ success: true, data: list });
    } catch (error) {
        next(error);
    }
});

router.patch("/:id/review", async (req, res, next) => {
    try {
        const { decision, rejectionReason, trustDomain } = reviewStudentVerificationSchema.parse(req.body);
        const doc = await reviewStudentVerification(req.user._id, req.params.id, decision, rejectionReason, trustDomain);
        res.json({ success: true, message: `Student verification ${decision.toLowerCase()}`, data: doc });
    } catch (error) {
        next(error);
    }
});

export default router;
