import { Router } from "express";

import protect from "../middleware/auth.middleware.js";
import Notification from "../models/Notification.js";

const router = Router();
router.use(protect);

router.get("/", async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
        const skip = (page - 1) * limit;

        const [items, total, unreadCount] = await Promise.all([
            Notification.find({ userId: req.user._id })
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Notification.countDocuments({ userId: req.user._id }),
            Notification.countDocuments({ userId: req.user._id, isRead: false })
        ]);

        res.json({ success: true, data: { items, total, unreadCount, page, limit } });
    } catch (error) {
        next(error);
    }
});

router.patch("/read-all", async (req, res, next) => {
    try {
        await Notification.updateMany(
            { userId: req.user._id, isRead: false },
            { $set: { isRead: true } }
        );
        res.json({ success: true, message: "All notifications marked read" });
    } catch (error) {
        next(error);
    }
});

router.patch("/:id/read", async (req, res, next) => {
    try {
        await Notification.updateOne(
            { _id: req.params.id, userId: req.user._id },
            { $set: { isRead: true } }
        );
        res.json({ success: true, message: "Notification marked read" });
    } catch (error) {
        next(error);
    }
});

export default router;
