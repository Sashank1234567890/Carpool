import { Router } from "express";
import { z } from "zod";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import Report from "../models/Report.js";
import Place from "../models/Place.js";
import Announcement from "../models/Announcement.js";
import Group from "../models/Group.js";
import Tenant from "../models/Tenant.js";
import AuditLog from "../models/AuditLog.js";
import { getPlanConfig } from "../config/plans.js";
import { assertWithinPlanLimit, getTenantUsage } from "../services/tenant.service.js";

const router = Router();
router.use(protect, requireAdmin);

router.get("/overview", async (req, res, next) => {
    try {
        const usage = await getTenantUsage(req.tenant._id);
        const planConfig = getPlanConfig(req.tenant.plan);
        const [openTrips, totalBookings, openReports] = await Promise.all([
            Trip.countDocuments({ status: "OPEN" }),
            Booking.countDocuments({}),
            Report.countDocuments({ status: { $in: ["OPEN", "UNDER_REVIEW"] } })
        ]);

        res.json({
            success: true,
            data: {
                tenant: {
                    id: req.tenant._id,
                    name: req.tenant.name,
                    slug: req.tenant.slug,
                    plan: req.tenant.plan,
                    status: req.tenant.status,
                    deletionScheduledAt: req.tenant.deletionScheduledAt || null
                },
                planConfig,
                usage,
                metrics: { openTrips, totalBookings, openReports }
            }
        });
    } catch (error) {
        next(error);
    }
});

router.get("/members", async (req, res, next) => {
    try {
        const members = await User.find({ isDeleted: false })
            .select("name email roles isVerifiedStudent studentDomain suspendedAt photoStatus createdAt")
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        res.json({ success: true, data: members });
    } catch (error) {
        next(error);
    }
});

router.get("/places", async (req, res, next) => {
    try {
        const places = await Place.find({}).sort({ name: 1 }).lean();
        res.json({ success: true, data: places });
    } catch (error) {
        next(error);
    }
});

router.post("/places", async (req, res, next) => {
    try {
        const body = z.object({
            name: z.string().trim().min(2).max(100),
            category: z.enum(["GATE", "HOSTEL", "LIBRARY", "METRO", "STATION", "AIRPORT", "OFFICE", "OTHER"]).optional(),
            coordinates: z.tuple([z.number(), z.number()]).optional()
        }).parse(req.body);
        const place = await Place.create(body);
        res.status(StatusCodes.CREATED).json({ success: true, data: place });
    } catch (error) {
        next(error);
    }
});

router.delete("/places/:id", async (req, res, next) => {
    try {
        await Place.deleteOne({ _id: req.params.id });
        res.json({ success: true, message: "Place removed" });
    } catch (error) {
        next(error);
    }
});

router.get("/announcements", async (req, res, next) => {
    try {
        const items = await Announcement.find({}).sort({ pinned: -1, createdAt: -1 }).lean();
        res.json({ success: true, data: items });
    } catch (error) {
        next(error);
    }
});

router.post("/announcements", async (req, res, next) => {
    try {
        await assertWithinPlanLimit(req.tenant, "announcements");
        const body = z.object({
            title: z.string().trim().min(2).max(120),
            body: z.string().trim().min(2).max(1000),
            pinned: z.boolean().optional()
        }).parse(req.body);

        const item = await Announcement.create({
            ...body,
            createdBy: req.user._id
        });
        res.status(StatusCodes.CREATED).json({ success: true, data: item });
    } catch (error) {
        next(error);
    }
});

router.post("/groups", async (req, res, next) => {
    try {
        await assertWithinPlanLimit(req.tenant, "groups");
        const body = z.object({
            name: z.string().trim().min(2).max(80),
            kind: z.enum(["HOSTEL", "BATCH", "CLUB", "DEPARTMENT", "SOCIETY"]).optional(),
            description: z.string().trim().max(300).optional()
        }).parse(req.body);

        const group = await Group.create({
            ...body,
            createdBy: req.user._id,
            memberIds: [req.user._id]
        });
        res.status(StatusCodes.CREATED).json({ success: true, data: group });
    } catch (error) {
        next(error);
    }
});

router.get("/export.csv", async (req, res, next) => {
    try {
        const trips = await Trip.find({}).sort({ startsAt: -1 }).limit(500).lean();
        const header = "tripId,pickup,destination,startsAt,status,totalSeats,availableSeats,estimatedFare\n";
        const rows = trips.map((t) =>
            [
                t._id,
                `"${String(t.pickup?.label || "").replace(/"/g, '""')}"`,
                `"${String(t.destination?.label || "").replace(/"/g, '""')}"`,
                t.startsAt ? new Date(t.startsAt).toISOString() : "",
                t.status,
                t.totalSeats,
                t.availableSeats,
                t.estimatedFare
            ].join(",")
        ).join("\n");

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${req.tenant.slug}-trips.csv"`);
        res.send(header + rows);
    } catch (error) {
        next(error);
    }
});

router.get("/data-export", async (req, res, next) => {
    try {
        const [members, trips, places, announcements] = await Promise.all([
            User.find({ isDeleted: false }).select("name email roles isVerifiedStudent createdAt").lean(),
            Trip.find({}).lean(),
            Place.find({}).lean(),
            Announcement.find({}).lean()
        ]);
        res.json({
            success: true,
            data: {
                exportedAt: new Date().toISOString(),
                tenant: { id: req.tenant._id, name: req.tenant.name, slug: req.tenant.slug, plan: req.tenant.plan },
                members,
                trips,
                places,
                announcements
            }
        });
    } catch (error) {
        next(error);
    }
});

router.post("/request-deletion", async (req, res, next) => {
    try {
        if (req.tenant.isPublicDefault) {
            return res.status(StatusCodes.BAD_REQUEST).json({
                success: false,
                message: "The default Public workspace cannot be deleted."
            });
        }
        const now = new Date();
        const scheduled = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        await Tenant.findByIdAndUpdate(req.tenant._id, {
            $set: {
                status: "pending_deletion",
                deletionRequestedAt: now,
                deletionScheduledAt: scheduled
            }
        });
        await AuditLog.create({
            tenantId: req.tenant._id,
            adminId: req.user._id,
            action: "TENANT_DELETION_REQUESTED",
            targetType: "TENANT",
            targetId: req.tenant._id,
            metadata: { scheduledFor: scheduled.toISOString() }
        });
        res.json({
            success: true,
            message: "Workspace scheduled for deletion after 30-day retention period.",
            data: { deletionScheduledAt: scheduled }
        });
    } catch (error) {
        next(error);
    }
});

export default router;
