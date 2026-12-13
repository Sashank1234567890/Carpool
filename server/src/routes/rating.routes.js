import { Router } from "express";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import { createReviewSchema, submitReview, listUserReviews } from "../services/rating.service.js";

const router = Router();
router.use(protect);

router.get("/user/:userId", async (req, res, next) => {
    try {
        const data = await listUserReviews(req.params.userId);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
});

router.post("/", async (req, res, next) => {
    try {
        const data = createReviewSchema.parse(req.body);
        const review = await submitReview(req.user._id, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Rating submitted",
            data: review
        });
    } catch (error) {
        next(error);
    }
});

export default router;
