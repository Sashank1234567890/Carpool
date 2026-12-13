import { Router } from "express";

import protect from "../middleware/auth.middleware.js";
import {
    withdrawJoinRequest,
    acceptJoinRequest,
    rejectJoinRequest
} from "../services/request.service.js";

const router = Router();
router.use(protect);

router.post("/:requestId/withdraw", async (req, res, next) => {
    try {
        const reqDoc = await withdrawJoinRequest(req.user._id, req.params.requestId);
        res.json({ success: true, message: "Request withdrawn", data: reqDoc });
    } catch (error) {
        next(error);
    }
});

router.post("/:requestId/accept", async (req, res, next) => {
    try {
        const result = await acceptJoinRequest(req.user._id, req.params.requestId);
        res.json({ success: true, message: "Request accepted", data: result });
    } catch (error) {
        next(error);
    }
});

router.post("/:requestId/reject", async (req, res, next) => {
    try {
        const reqDoc = await rejectJoinRequest(req.user._id, req.params.requestId);
        res.json({ success: true, message: "Request rejected", data: reqDoc });
    } catch (error) {
        next(error);
    }
});

export default router;
