import { randomBytes, timingSafeEqual } from "crypto";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_COOKIE_NAME = "cabpool_csrf";

export const issueCsrfToken = (res) => {
    const token = randomBytes(24).toString("hex");
    res.cookie(CSRF_COOKIE_NAME, token, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/"
    });
    return token;
};

/**
 * Double-submit cookie CSRF guard for cookie-authenticated mutations.
 * Skips requests without an auth cookie so unauthenticated requests
 * continue to reach `protect` and receive 401.
 */
export const csrfProtect = (req, res, next) => {
    if (SAFE_METHODS.has(req.method) || req.path === "/api/billing/webhook") {
        return next();
    }

    const authCookieName = process.env.COOKIE_NAME || "cabpool_token";
    const hasAuthCookie = Boolean(req.cookies?.[authCookieName]);

    if (!hasAuthCookie) {
        return next();
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
    const headerToken = req.get("x-csrf-token");

    if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length) {
        return res.status(403).json({
            success: false,
            message: "Invalid or missing CSRF token."
        });
    }

    const a = Buffer.from(cookieToken);
    const b = Buffer.from(headerToken);

    if (!timingSafeEqual(a, b)) {
        return res.status(403).json({
            success: false,
            message: "Invalid or missing CSRF token."
        });
    }

    return next();
};
