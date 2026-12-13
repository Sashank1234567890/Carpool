import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import { runWithTenant } from "../context/tenantContext.js";
import { ensurePublicTenant } from "../services/tenant.service.js";

export function requestLoggerAndId(req, res, next) {
    req.requestId = req.headers["x-request-id"] || crypto.randomUUID();
    res.setHeader("X-Request-Id", req.requestId);
    const start = Date.now();
    res.on("finish", () => {
        if (process.env.NODE_ENV !== "test") {
            const tenantSlug = req.tenant?.slug || "unknown";
            console.log(JSON.stringify({
                ts: new Date().toISOString(),
                requestId: req.requestId,
                tenant: tenantSlug,
                method: req.method,
                path: req.originalUrl,
                status: res.statusCode,
                ms: Date.now() - start
            }));
        }
    });
    next();
}

export async function resolveTenantContext(req, res, next) {
    try {
        if (
            mongoose.connection.readyState !== 1 ||
            req.path === "/" ||
            req.path === "/api/health" ||
            req.path === "/api/ready"
        ) {
            return next();
        }

        const requestedSlug = (
            req.headers["x-tenant-slug"] ||
            req.query?.tenant ||
            ""
        ).toString().trim().toLowerCase();

        let tenant = null;

        if (requestedSlug) {
            tenant = await Tenant.findOne({ slug: requestedSlug });
            if (!tenant) {
                return res.status(404).json({
                    success: false,
                    message: "Organization workspace not found"
                });
            }
            req.requestedTenantSlug = requestedSlug;
        } else {
            const cookieName = process.env.COOKIE_NAME || "cabpool_token";
            const token = req.cookies?.[cookieName];
            if (token && process.env.JWT_SECRET) {
                try {
                    const decoded = jwt.verify(token, process.env.JWT_SECRET);
                    if (decoded?.tenantId) {
                        tenant = await Tenant.findById(decoded.tenantId);
                    } else if (decoded?.sub) {
                        const u = await User.findById(decoded.sub).setOptions({ skipTenantFilter: true }).select("tenantId").lean();
                        if (u?.tenantId) {
                            tenant = await Tenant.findById(u.tenantId);
                        }
                    }
                } catch {
                    // Ignore invalid token here; protect() handles auth errors
                }
            }
        }

        if (!tenant) {
            tenant = await ensurePublicTenant();
        }

        if (tenant.status === "suspended" && !req.originalUrl.startsWith("/api/super-admin")) {
            return res.status(403).json({
                success: false,
                message: "This organization workspace is suspended."
            });
        }

        req.tenant = tenant;
        const bypassTenantIsolation = req.originalUrl.startsWith("/api/super-admin");

        return runWithTenant({
            tenantId: tenant._id,
            slug: tenant.slug,
            isPublicDefault: Boolean(tenant.isPublicDefault),
            bypassTenantIsolation
        }, next);
    } catch (error) {
        return next(error);
    }
}
