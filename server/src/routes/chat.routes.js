import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

import protect from "../middleware/auth.middleware.js";
import { getTripMessages, sendTripMessage } from "../services/chat.service.js";
import { getIO } from "../sockets/index.js";

const router = Router();
router.use(protect);

const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Slow down! Too many messages." }
});

const messageSchema = z.object({
    message: z.string().trim().min(1).max(2000)
});

router.get("/:tripId", async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
        const data = await getTripMessages(req.params.tripId, req.user._id, page, limit);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
});

router.post("/:tripId", chatLimiter, async (req, res, next) => {
    try {
        const { message } = messageSchema.parse(req.body);
        const saved = await sendTripMessage(req.params.tripId, req.user._id, message);
        const io = getIO();
        if (io) {
            io.to(`chat:${req.params.tripId}`).emit("chat:message", saved);
        }
        res.status(StatusCodes.CREATED).json({ success: true, data: saved });
    } catch (error) {
        next(error);
    }
});

export default router;
