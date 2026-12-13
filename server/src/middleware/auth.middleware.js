import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getTenantContext } from "../context/tenantContext.js";

const protect = async (req, res, next) => {
    try {
        const cookieName = process.env.COOKIE_NAME || "cabpool_token";
        const token = req.cookies?.[cookieName];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.sub).setOptions({ skipTenantFilter: true });

        if (!user || user.isDeleted || user.suspendedAt) {
            return res.status(401).json({
                success: false,
                message: "Account unavailable."
            });
        }

        const isSuperAdmin = user.roles?.includes("SUPER_ADMIN");
        const ctx = getTenantContext();

        if (!user.tenantId && ctx?.tenantId) {
            user.tenantId = ctx.tenantId;
            await User.updateOne(
                { _id: user._id },
                { $set: { tenantId: ctx.tenantId } }
            ).setOptions({ skipTenantFilter: true });
        }

        if (!isSuperAdmin && req.requestedTenantSlug && ctx?.tenantId && user.tenantId) {
            if (user.tenantId.toString() !== ctx.tenantId.toString()) {
                return res.status(403).json({
                    success: false,
                    message: "Cross-tenant access denied."
                });
            }
        }

        req.user = user;
        next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication."
        });
    }
};

export default protect;
