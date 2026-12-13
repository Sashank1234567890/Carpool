import { Router } from "express";
import { z } from "zod";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import { requireSuperAdmin } from "../middleware/admin.middleware.js";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import Report from "../models/Report.js";
import AuditLog from "../models/AuditLog.js";

const router = Router();
router.use(protect, requireSuperAdmin);

router.get("/overview", async (req, res, next) => {
    try {
        const [tenantsCount, activeTenants, totalUsers, totalTrips, totalBookings, openReports] = await Promise.all([
            Tenant.countDocuments({}),
            Tenant.countDocuments({ status: { $in: ["active", "trial"] } }),
            User.countDocuments({ isDeleted: false }).setOptions({ skipTenantFilter: true }),
            Trip.countDocuments({}).setOptions({ skipTenantFilter: true }),
            Booking.countDocuments({}).setOptions({ skipTenantFilter: true }),
            Report.countDocuments({ status: { $in: ["OPEN", "UNDER_REVIEW"] } }).setOptions({ skipTenantFilter: true })
        ]);

        res.json({
            success: true,
            data: {
                tenantsCount,
                activeTenants,
                totalUsers,
                totalTrips,
                totalBookings,
                openReports
            }
        });
    } catch (error) {
        next(error);
    }
});

router.get("/tenants", async (req, res, next) => {
    try {
        const tenants = await Tenant.find({}).sort({ createdAt: -1 }).lean();
        res.json({ success: true, data: tenants });
    } catch (error) {
        next(error);
    }
});

router.patch("/tenants/:id", async (req, res, next) => {
    try {
        const body = z.object({
            status: z.enum(["trial", "active", "suspended", "pending_deletion"]).optional(),
            plan: z.enum(["FREE", "PRO", "ENTERPRISE"]).optional()
        }).parse(req.body);

        const tenant = await Tenant.findByIdAndUpdate(
            req.params.id,
            { $set: body },
            { returnDocument: "after" }
        );
        if (!tenant) {
            return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Tenant not found" });
        }

        await AuditLog.create({
            tenantId: tenant._id,
            adminId: req.user._id,
            action: "SUPER_ADMIN_TENANT_UPDATE",
            targetType: "TENANT",
            targetId: tenant._id,
            metadata: body
        });

        res.json({ success: true, message: "Tenant updated", data: tenant });
    } catch (error) {
        next(error);
    }
});

router.get("/reports", async (req, res, next) => {
    try {
        const reports = await Report.find({})
            .setOptions({ skipTenantFilter: true })
            .populate("reporterId", "name email")
            .populate("reportedUserId", "name email")
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        res.json({ success: true, data: reports });
    } catch (error) {
        next(error);
    }
});

router.get("/audit-logs", async (req, res, next) => {
    try {
        const logs = await AuditLog.find({})
            .setOptions({ skipTenantFilter: true })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        res.json({ success: true, data: logs });
    } catch (error) {
        next(error);
    }
});

export default router;
