import jwt from "jsonwebtoken";
import User from "../models/User.js";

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

        const user = await User.findById(decoded.sub);

        if (!user || user.isDeleted || user.suspendedAt) {
            return res.status(401).json({
                success: false,
                message: "Account unavailable."
            });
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
