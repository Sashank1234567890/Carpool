import User from "../models/User.js";

export async function requireAdmin(req, res, next) {
  try {
    const user = await User.findOne({
      _id: req.user.id,
      roles: { $in: ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"] },
      isDeleted: false,
      suspendedAt: null
    }).setOptions({ skipTenantFilter: true });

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

export async function requireSuperAdmin(req, res, next) {
  try {
    const user = await User.findOne({
      _id: req.user.id,
      roles: "SUPER_ADMIN",
      isDeleted: false,
      suspendedAt: null
    }).setOptions({ skipTenantFilter: true });

    if (!user) {
      return res.status(403).json({
        success: false,
        message: "Super Admin access required"
      });
    }

    next();
  } catch (error) {
    next(error);
  }
}
