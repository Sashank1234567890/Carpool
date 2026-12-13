import bcrypt from "bcryptjs";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Group from "../models/Group.js";
import Announcement from "../models/Announcement.js";
import Place from "../models/Place.js";
import AuditLog from "../models/AuditLog.js";
import { getPlanConfig } from "../config/plans.js";
import { runWithTenant } from "../context/tenantContext.js";

const DEFAULT_COLORS = {
    primary: "#4F46E5",
    primaryHover: "#4338CA",
    primarySoft: "#EEF2FF"
};

function hexToRgb(hex) {
    if (typeof hex !== "string") return null;
    const clean = hex.trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16)
    };
}

function relativeLuminance({ r, g, b }) {
    const [rs, gs, bs] = [r, g, b].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function contrastRatioWithWhite(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    const lum = relativeLuminance(rgb);
    return (1.0 + 0.05) / (lum + 0.05);
}

export function validateBrandColors(primaryHex) {
    const ratio = contrastRatioWithWhite(primaryHex);
    if (ratio < 4.5) {
        return {
            valid: false,
            ratio: Number(ratio.toFixed(2)),
            colors: { ...DEFAULT_COLORS }
        };
    }
    const rgb = hexToRgb(primaryHex);
    const darken = (v) => Math.max(0, Math.round(v * 0.85)).toString(16).padStart(2, "0");
    const primaryHover = `#${darken(rgb.r)}${darken(rgb.g)}${darken(rgb.b)}`.toUpperCase();
    const tint = (v) => Math.min(255, Math.round(v + (255 - v) * 0.9)).toString(16).padStart(2, "0");
    const primarySoft = `#${tint(rgb.r)}${tint(rgb.g)}${tint(rgb.b)}`.toUpperCase();

    return {
        valid: true,
        ratio: Number(ratio.toFixed(2)),
        colors: {
            primary: primaryHex.toUpperCase(),
            primaryHover,
            primarySoft
        }
    };
}

export async function ensurePublicTenant() {
    let pub = await Tenant.findOne({ slug: "public" });
    if (!pub) {
        try {
            pub = await Tenant.create({
                name: "CabPool Public",
                slug: "public",
                status: "active",
                plan: "ENTERPRISE",
                isPublicDefault: true,
                settings: {
                    allowedRideTypes: ["SHARED", "PRIVATE"],
                    campusMode: false,
                    groupsEnabled: true,
                    maxDailyRidesPerDriver: 4,
                    minMinutesBetweenRides: 60
                }
            });
        } catch (err) {
            if (err.code === 11000) {
                pub = await Tenant.findOne({ slug: "public" });
            } else {
                throw err;
            }
        }
    }
    return pub;
}

export async function getTenantUsage(tenantId) {
    return runWithTenant({ tenantId }, async () => {
        const startOfMonth = new Date();
        startOfMonth.setUTCDate(1);
        startOfMonth.setUTCHours(0, 0, 0, 0);

        const [activeMembers, tripsThisMonth, groupsCount, announcementsCount] = await Promise.all([
            User.countDocuments({ isDeleted: false, suspendedAt: null }),
            Trip.countDocuments({ createdAt: { $gte: startOfMonth } }),
            Group.countDocuments({}),
            Announcement.countDocuments({ isActive: true })
        ]);

        return {
            activeMembers,
            tripsThisMonth,
            groupsCount,
            announcementsCount
        };
    });
}

export async function assertWithinPlanLimit(tenant, metric) {
    if (!tenant) return;
    const planConfig = getPlanConfig(tenant.plan || "FREE");
    const usage = await getTenantUsage(tenant._id);

    const map = {
        members: { current: usage.activeMembers, max: planConfig.limits.maxActiveMembers, label: "active members" },
        trips: { current: usage.tripsThisMonth, max: planConfig.limits.maxTripsPerMonth, label: "monthly trips" },
        groups: { current: usage.groupsCount, max: planConfig.limits.maxGroups, label: "groups" },
        announcements: { current: usage.announcementsCount, max: planConfig.limits.maxAnnouncements, label: "announcements" }
    };

    const check = map[metric];
    if (!check) return;

    if (check.current >= check.max) {
        const err = new Error(
            `Plan limit reached: ${planConfig.name} plan allows up to ${check.max} ${check.label}. Upgrade to Pro or Enterprise to unlock more.`
        );
        err.statusCode = 403;
        err.code = "PLAN_LIMIT_REACHED";
        throw err;
    }
}

export async function onboardTenant({
    name,
    slug,
    adminName,
    adminEmail,
    adminPassword,
    verifiedEmailDomains = [],
    primaryColor,
    logoUrl = null,
    places = []
}) {
    const normalizedSlug = slug.trim().toLowerCase();
    const existing = await Tenant.findOne({ slug: normalizedSlug });
    if (existing) {
        const err = new Error("Organization slug is already taken");
        err.statusCode = 409;
        throw err;
    }

    const existingEmail = await User.findOne({ email: adminEmail.toLowerCase() }).setOptions({ skipTenantFilter: true });
    if (existingEmail) {
        const err = new Error("Admin email is already registered");
        err.statusCode = 409;
        throw err;
    }

    const brandCheck = primaryColor ? validateBrandColors(primaryColor) : { valid: true, colors: DEFAULT_COLORS };

    const tenant = await Tenant.create({
        name: name.trim(),
        slug: normalizedSlug,
        logoUrl,
        brandColor: brandCheck.colors,
        verifiedEmailDomains: verifiedEmailDomains.map((d) => d.trim().toLowerCase()).filter(Boolean),
        status: "trial",
        plan: "FREE",
        settings: {
            campusMode: verifiedEmailDomains.length > 0,
            groupsEnabled: true
        }
    });

    const passwordHash = await bcrypt.hash(adminPassword, 12);

    return runWithTenant({ tenantId: tenant._id }, async () => {
        const adminUser = await User.create({
            tenantId: tenant._id,
            name: adminName.trim(),
            email: adminEmail.trim().toLowerCase(),
            passwordHash,
            age: 25,
            roles: ["RIDER", "TENANT_ADMIN", "ADMIN"],
            isEmailVerified: true,
            isVerifiedStudent: verifiedEmailDomains.length > 0
        });

        if (Array.isArray(places) && places.length > 0) {
            await Place.insertMany(
                places.map((p) => ({
                    tenantId: tenant._id,
                    name: p.name.trim(),
                    category: p.category || "OTHER",
                    coordinates: p.coordinates || [77.1926, 28.5450]
                }))
            );
        }

        await AuditLog.create({
            tenantId: tenant._id,
            adminId: adminUser._id,
            action: "TENANT_ONBOARDED",
            targetType: "TENANT",
            targetId: tenant._id,
            metadata: { slug: tenant.slug, plan: tenant.plan }
        });

        return { tenant, adminUser, brandContrastValid: brandCheck.valid };
    });
}
