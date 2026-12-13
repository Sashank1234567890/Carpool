import { Router } from "express";
import { z } from "zod";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import Report from "../models/Report.js";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import DriverProfile from "../models/DriverProfile.js";
import { disconnectUserSockets } from "../sockets/index.js";

const router = Router();
router.use(protect, requireAdmin);

const resolveReportSchema = z.object({
    status: z.enum(["UNDER_REVIEW", "RESOLVED", "DISMISSED"]),
    adminNotes: z.string().trim().max(1000).optional()
});

router.get("/reports", async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
        const skip = (page - 1) * limit;

        const [items, total] = await Promise.all([
            Report.find()
                .populate("reporterId", "name email")
                .populate("reportedUserId", "name email suspendedAt")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Report.countDocuments()
        ]);

        res.json({ success: true, data: { items, total, page, limit } });
    } catch (error) {
        next(error);
    }
});

router.patch("/reports/:id", async (req, res, next) => {
    try {
        const { status, adminNotes } = resolveReportSchema.parse(req.body);
        const report = await Report.findByIdAndUpdate(
            req.params.id,
            {
                $set: {
                    status,
                    adminNotes: adminNotes || null,
                    reviewedBy: req.user._id,
                    reviewedAt: new Date()
                }
            },
            { returnDocument: "after" }
        );
        if (!report) {
            return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Report not found" });
        }
        res.json({ success: true, message: "Report updated", data: report });
    } catch (error) {
        next(error);
    }
});

router.post("/users/:userId/suspend", async (req, res, next) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.params.userId,
            { $set: { suspendedAt: new Date() } },
            { returnDocument: "after" }
        );
        if (!user) {
            return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "User not found" });
        }

        await Trip.updateMany(
            { ownerId: user._id, startsAt: { $gt: new Date() }, status: { $in: ["OPEN", "FULL"] } },
            { $set: { status: "CANCELLED" } }
        );
        await disconnectUserSockets(user._id);

        res.json({ success: true, message: "User suspended immediately" });
    } catch (error) {
        next(error);
    }
});

router.post("/users/:userId/unsuspend", async (req, res, next) => {
    try {
        await User.updateOne({ _id: req.params.userId }, { $set: { suspendedAt: null } });
        res.json({ success: true, message: "User unsuspended" });
    } catch (error) {
        next(error);
    }
});

router.get("/stats", async (req, res, next) => {
    try {
        const [
            totalUsers,
            verifiedStudents,
            approvedDrivers,
            totalTrips,
            totalBookings,
            openReports
        ] = await Promise.all([
            User.countDocuments({ isDeleted: false }),
            User.countDocuments({ isDeleted: false, isVerifiedStudent: true }),
            DriverProfile.countDocuments({ verificationStatus: "APPROVED" }),
            Trip.countDocuments(),
            Booking.countDocuments(),
            Report.countDocuments({ status: { $in: ["OPEN", "UNDER_REVIEW"] } })
        ]);

        res.json({
            success: true,
            data: {
                totalUsers,
                verifiedStudents,
                approvedDrivers,
                totalTrips,
                totalBookings,
                openReports
            }
        });
    } catch (error) {
        next(error);
    }
});

export default router;
