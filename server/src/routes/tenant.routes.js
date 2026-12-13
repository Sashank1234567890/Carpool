import { Router } from "express";
import { z } from "zod";
import { StatusCodes } from "http-status-codes";

import Tenant from "../models/Tenant.js";
import Place from "../models/Place.js";
import Announcement from "../models/Announcement.js";
import protect from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import { onboardTenant, validateBrandColors } from "../services/tenant.service.js";
import { runWithTenant } from "../context/tenantContext.js";

const router = Router();

const onboardSchema = z.object({
    name: z.string().trim().min(2).max(100),
    slug: z.string().trim().min(2).max(40).regex(/^[a-z0-9-]+$/),
    adminName: z.string().trim().min(2).max(80),
    adminEmail: z.string().trim().email(),
    adminPassword: z.string().min(8).max(72),
    verifiedEmailDomains: z.array(z.string().trim()).optional(),
    primaryColor: z.string().trim().optional(),
    places: z.array(z.object({
        name: z.string().trim().min(2).max(100),
        category: z.enum(["GATE", "HOSTEL", "LIBRARY", "METRO", "STATION", "AIRPORT", "OFFICE", "OTHER"]).optional(),
        coordinates: z.tuple([z.number(), z.number()]).optional()
    })).optional()
});

const brandingSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    logoUrl: z.string().trim().max(500).nullable().optional(),
    primaryColor: z.string().trim().optional(),
    verifiedEmailDomains: z.array(z.string().trim().toLowerCase()).optional(),
    settings: z.object({
        campusMode: z.boolean().optional(),
        groupsEnabled: z.boolean().optional(),
        maxDailyRidesPerDriver: z.number().int().min(1).max(20).optional(),
        minMinutesBetweenRides: z.number().int().min(15).max(480).optional()
    }).optional()
});

function serializeTenantPublic(tenant) {
    return {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        logoUrl: tenant.logoUrl || null,
        brandColor: tenant.brandColor,
        status: tenant.status,
        plan: tenant.plan,
        verifiedEmailDomains: tenant.verifiedEmailDomains || [],
        settings: tenant.settings,
        isPublicDefault: Boolean(tenant.isPublicDefault)
    };
}

router.post("/onboard", async (req, res, next) => {
    try {
        const data = onboardSchema.parse(req.body);
        const result = await onboardTenant(data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Organization workspace created on 14-day trial.",
            data: {
                tenant: serializeTenantPublic(result.tenant),
                brandContrastValid: result.brandContrastValid,
                adminEmail: result.adminUser.email
            }
        });
    } catch (error) {
        next(error);
    }
});

router.get("/current", async (req, res, next) => {
    try {
        const [places, announcements] = await Promise.all([
            Place.find({ isActive: true }).sort({ name: 1 }).lean(),
            Announcement.find({ isActive: true }).sort({ pinned: -1, createdAt: -1 }).limit(5).lean()
        ]);
        res.json({
            success: true,
            data: {
                tenant: serializeTenantPublic(req.tenant),
                places,
                announcements
            }
        });
    } catch (error) {
        next(error);
    }
});

router.get("/by-slug/:slug", async (req, res, next) => {
    try {
        const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
        if (!tenant) {
            return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Organization not found" });
        }
        const [places, announcements] = await runWithTenant({ tenantId: tenant._id }, () => Promise.all([
            Place.find({ isActive: true }).sort({ name: 1 }).lean(),
            Announcement.find({ isActive: true }).sort({ pinned: -1, createdAt: -1 }).limit(5).lean()
        ]));
        res.json({
            success: true,
            data: {
                tenant: serializeTenantPublic(tenant),
                places,
                announcements
            }
        });
    } catch (error) {
        next(error);
    }
});

router.patch("/current/branding", protect, requireAdmin, async (req, res, next) => {
    try {
        const data = brandingSchema.parse(req.body);
        const tenant = await Tenant.findById(req.tenant._id);
        if (!tenant) {
            return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Tenant not found" });
        }

        let contrastWarning = null;
        if (data.primaryColor) {
            const check = validateBrandColors(data.primaryColor);
            tenant.brandColor = check.colors;
            if (!check.valid) {
                contrastWarning = `Primary color contrast (${check.ratio}:1) is below WCAG AA (4.5:1). Fallback applied.`;
            }
        }
        if (data.name) tenant.name = data.name;
        if (data.logoUrl !== undefined) tenant.logoUrl = data.logoUrl;
        if (data.verifiedEmailDomains) tenant.verifiedEmailDomains = data.verifiedEmailDomains;
        if (data.settings) {
            tenant.settings = { ...tenant.settings.toObject?.() || tenant.settings, ...data.settings };
        }

        await tenant.save();
        res.json({
            success: true,
            message: contrastWarning || "Workspace branding updated.",
            data: {
                tenant: serializeTenantPublic(tenant),
                contrastWarning
            }
        });
    } catch (error) {
        next(error);
    }
});

export default router;
