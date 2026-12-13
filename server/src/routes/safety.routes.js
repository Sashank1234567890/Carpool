import { Router } from "express";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import {
    blockUserSchema,
    reportUserSchema,
    blockUser,
    unblockUser,
    listMyBlocks,
    createReport
} from "../services/safety.service.js";

const router = Router();
router.use(protect);

router.get("/blocks", async (req, res, next) => {
    try {
        const blocks = await listMyBlocks(req.user._id);
        res.json({ success: true, data: blocks });
    } catch (error) {
        next(error);
    }
});

router.post("/block", async (req, res, next) => {
    try {
        const data = blockUserSchema.parse(req.body);
        const result = await blockUser(req.user._id, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "User blocked",
            data: result
        });
    } catch (error) {
        next(error);
    }
});

router.delete("/block/:userId", async (req, res, next) => {
    try {
        await unblockUser(req.user._id, req.params.userId);
        res.json({ success: true, message: "User unblocked" });
    } catch (error) {
        next(error);
    }
});

router.post("/report", async (req, res, next) => {
    try {
        const data = reportUserSchema.parse(req.body);
        const report = await createReport(req.user._id, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Report submitted",
            data: report
        });
    } catch (error) {
        next(error);
    }
});

export default router;
