import User from "../models/User.js";

export async function requireAdmin(req, res, next) {
  try {
    const user = await User.findOne({
      _id: req.user.id,
      roles: "ADMIN",
      isDeleted: false,
      suspendedAt: null
    });

    if (!user) {
      return res.status(403).json({
        success: false,
        message: "Admin access required"
      });
    }

    next();
  } catch (error) {
    next(error);
  }
}
