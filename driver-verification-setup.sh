
#!/bin/bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
SERVER="$ROOT/server"
cd "$SERVER"

echo "======================================"
echo " CABPOOL DRIVER VERIFICATION SETUP"
echo "======================================"

# 1. Verify existing files
for file in \
  src/models/User.js \
  src/models/DriverProfile.js \
  src/models/Cab.js \
  src/middleware/auth.middleware.js \
  src/app.js
do
  if [ ! -f "$file" ]; then
    echo "Missing required file: $file"
    exit 1
  fi
done

# 2. Create validator
cat > src/validators/driver.validator.js <<'EOF'
import { z } from "zod";

const documentKey = z.string().trim().min(5).max(300);

export const driverApplicationSchema = z.object({
  licenseNumber: z.string().trim().min(5).max(30)
    .regex(/^[A-Za-z0-9 -]+$/),
  licenseDocumentKey: documentKey,
  licenseExpiryDate: z.coerce.date().refine(
    date => date > new Date(),
    "Driving licence must not be expired"
  )
});

export const vehicleApplicationSchema = z.object({
  vehicleNumber: z.string().trim().min(5).max(20)
    .regex(/^[A-Za-z0-9 -]+$/),
  vehicleModel: z.string().trim().min(2).max(80),
  vehicleType: z.enum(["HATCHBACK", "SEDAN", "SUV", "OTHER"]),
  totalSeats: z.number().int().min(2).max(12),
  luggageCapacity: z.number().min(0).max(20).default(0),
  rcDocumentKey: documentKey,
  insuranceDocumentKey: documentKey.nullable().optional(),
  pucDocumentKey: documentKey.nullable().optional()
});

export const reviewDecisionSchema = z.object({
  decision: z.enum([
    "APPROVED",
    "REJECTED",
    "RESUBMISSION_REQUIRED"
  ]),
  rejectionReason: z.string().trim().max(500).optional()
}).refine(
  data => data.decision === "APPROVED" ||
    Boolean(data.rejectionReason),
  {
    message: "A reason is required for rejection or resubmission",
    path: ["rejectionReason"]
  }
);
EOF

# 3. Create driver service
cat > src/services/driver.service.js <<'EOF'
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import User from "../models/User.js";

export async function submitDriverApplication(userId, data) {
  const user = await User.findOne({
    _id: userId,
    isDeleted: false,
    suspendedAt: null
  });

  if (!user || !user.isEmailVerified) {
    throw new Error("Verified account required");
  }

  const existing = await DriverProfile.findOne({ userId });

  if (existing && existing.verificationStatus === "SUSPENDED") {
    throw new Error("Suspended drivers cannot reapply");
  }

  if (existing && existing.verificationStatus === "APPROVED") {
    throw new Error("Driver is already approved");
  }

  if (existing && existing.verificationStatus === "PENDING") {
    throw new Error("Application is already pending");
  }

  const profile = await DriverProfile.findOneAndUpdate(
    { userId },
    {
      ...data,
      verificationStatus: "PENDING",
      rejectionReason: null,
      reviewedBy: null,
      reviewedAt: null
    },
    { new: true, upsert: true, runValidators: true }
  );

  await User.updateOne(
    { _id: userId },
    { $addToSet: { roles: "DRIVER" } }
  );

  return profile;
}

export async function submitVehicleApplication(userId, data) {
  const profile = await DriverProfile.findOne({
    userId,
    verificationStatus: "APPROVED"
  });

  if (!profile) {
    throw new Error("Approved driving licence required first");
  }

  const vehicle = await Cab.create({
    driverId: userId,
    ...data,
    verificationStatus: "PENDING"
  });

  return vehicle;
}

export async function getDriverVerification(userId) {
  const [profile, vehicles] = await Promise.all([
    DriverProfile.findOne({ userId }).lean(),
    Cab.find({ driverId: userId }).lean()
  ]);

  return { profile, vehicles };
}

export async function canPublishTrips(userId) {
  const profile = await DriverProfile.exists({
    userId,
    verificationStatus: "APPROVED"
  });

  if (!profile) return false;

  const vehicle = await Cab.exists({
    driverId: userId,
    verificationStatus: "APPROVED",
    status: "ACTIVE"
  });

  return Boolean(vehicle);
}
EOF

# 4. Create admin middleware
cat > src/middleware/admin.middleware.js <<'EOF'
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
EOF

# 5. Create admin review service
cat > src/services/driver-review.service.js <<'EOF'
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";

export async function listPendingApplications() {
  const [drivers, vehicles] = await Promise.all([
    DriverProfile.find({
      verificationStatus: { $in: ["PENDING", "RESUBMISSION_REQUIRED"] }
    }).populate("userId", "name email").lean(),

    Cab.find({
      verificationStatus: { $in: ["PENDING", "RESUBMISSION_REQUIRED"] }
    }).populate("driverId", "name email").lean()
  ]);

  return { drivers, vehicles };
}

export async function reviewDriver(
  profileId,
  adminId,
  decision,
  reason
) {
  const profile = await DriverProfile.findOneAndUpdate(
    {
      _id: profileId,
      verificationStatus: {
        $in: ["PENDING", "RESUBMISSION_REQUIRED"]
      }
    },
    {
      $set: {
        verificationStatus: decision,
        rejectionReason: reason || null,
        reviewedBy: adminId,
        reviewedAt: new Date()
      }
    },
    { new: true, runValidators: true }
  );

  if (!profile) {
    const exists = await DriverProfile.exists({ _id: profileId });
    throw new Error(
      exists ? "Application is not reviewable" : "Driver application not found"
    );
  }

  return profile;
}

export async function reviewVehicle(
  vehicleId,
  adminId,
  decision,
  reason
) {
  const vehicle = await Cab.findOneAndUpdate(
    {
      _id: vehicleId,
      verificationStatus: {
        $in: ["PENDING", "RESUBMISSION_REQUIRED"]
      }
    },
    {
      $set: {
        verificationStatus: decision,
        rejectionReason: reason || null,
        reviewedBy: adminId,
        reviewedAt: new Date()
      }
    },
    { new: true, runValidators: true }
  );

  if (!vehicle) {
    const exists = await Cab.exists({ _id: vehicleId });
    throw new Error(
      exists ? "Vehicle application is not reviewable" : "Vehicle application not found"
    );
  }

  return vehicle;
}
EOF

# 6. Create driver controller
cat > src/controllers/driver.controller.js <<'EOF'
import {
  driverApplicationSchema,
  vehicleApplicationSchema
} from "../validators/driver.validator.js";

import {
  submitDriverApplication,
  submitVehicleApplication,
  getDriverVerification
} from "../services/driver.service.js";

export async function applyAsDriver(req, res, next) {
  try {
    const data = driverApplicationSchema.parse(req.body);

    const profile = await submitDriverApplication(
      req.user.id,
      data
    );

    res.status(201).json({
      success: true,
      message: "Driver application submitted",
      data: profile
    });
  } catch (error) {
    next(error);
  }
}

export async function addVehicle(req, res, next) {
  try {
    const data = vehicleApplicationSchema.parse(req.body);

    const vehicle = await submitVehicleApplication(
      req.user.id,
      data
    );

    res.status(201).json({
      success: true,
      message: "Vehicle application submitted",
      data: vehicle
    });
  } catch (error) {
    next(error);
  }
}

export async function myVerification(req, res, next) {
  try {
    const data = await getDriverVerification(req.user.id);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}
EOF

# 7. Create admin controller
cat > src/controllers/driver-review.controller.js <<'EOF'
import { reviewDecisionSchema } from "../validators/driver.validator.js";

import {
  listPendingApplications,
  reviewDriver,
  reviewVehicle
} from "../services/driver-review.service.js";

export async function pendingApplications(req, res, next) {
  try {
    const data = await listPendingApplications();

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function decideDriver(req, res, next) {
  try {
    const input = reviewDecisionSchema.parse(req.body);

    const data = await reviewDriver(
      req.params.id,
      req.user.id,
      input.decision,
      input.rejectionReason
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function decideVehicle(req, res, next) {
  try {
    const input = reviewDecisionSchema.parse(req.body);

    const data = await reviewVehicle(
      req.params.id,
      req.user.id,
      input.decision,
      input.rejectionReason
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
EOF

# 8. Create routes
cat > src/routes/driver.routes.js <<'EOF'
import { Router } from "express";

import protect from "../middleware/auth.middleware.js";

import {
  applyAsDriver,
  addVehicle,
  myVerification
} from "../controllers/driver.controller.js";

const router = Router();

router.use(protect);

router.post("/apply", applyAsDriver);
router.post("/vehicles", addVehicle);
router.get("/me", myVerification);

export default router;
EOF

cat > src/routes/admin-driver.routes.js <<'EOF'
import { Router } from "express";

import protect from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";

import {
  pendingApplications,
  decideDriver,
  decideVehicle
} from "../controllers/driver-review.controller.js";

const router = Router();

router.use(protect, requireAdmin);

router.get("/pending", pendingApplications);
router.patch("/drivers/:id/review", decideDriver);
router.patch("/vehicles/:id/review", decideVehicle);

export default router;
EOF

# 9. Mount routes without replacing existing app
node --input-type=module <<'EOF'
import fs from "node:fs";

const path = "src/app.js";
let source = fs.readFileSync(path, "utf8");

if (!source.includes('"/api/drivers"')) {
  source = source.replace(
    'export default app;',
    `import driverRoutes from "./routes/driver.routes.js";
import adminDriverRoutes from "./routes/admin-driver.routes.js";

app.use("/api/drivers", driverRoutes);
app.use("/api/admin/driver-verification", adminDriverRoutes);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  let status = 500;
  let message = "Internal server error";

  if (error.name === "ZodError") {
    status = 400;
    message = "Validation failed";
  } else if (error.code === 11000) {
    status = 409;
    message = "A record with this value already exists";
  } else if (error.name === "CastError") {
    status = 400;
    message = "Invalid resource identifier";
  } else if (error.statusCode && error.statusCode >= 400) {
    status = error.statusCode;
    message = error.message;
  }

  if (status === 500) {
    console.error("API error:", error.message);
  }

  res.status(status).json({
    success: false,
    message,
    ...(error.name === "ZodError" ? { errors: error.issues } : {})
  });
});

export default app;`
  );
}

fs.writeFileSync(path, source);
EOF


# 9. Create driver validator tests
mkdir -p tests

cat > tests/driver.validator.test.js <<'EOF'
import { describe, it, expect } from "vitest";

import {
  driverApplicationSchema,
  vehicleApplicationSchema,
  reviewDecisionSchema
} from "../src/validators/driver.validator.js";

describe("Driver application validation", () => {
  it("accepts a valid future-expiry application", () => {
    const result = driverApplicationSchema.safeParse({
      licenseNumber: "DL-12345-2026",
      licenseDocumentKey: "private/license-document-123",
      licenseExpiryDate: "2030-12-31"
    });

    expect(result.success).toBe(true);
  });

  it("rejects an expired licence", () => {
    const result = driverApplicationSchema.safeParse({
      licenseNumber: "DL-12345",
      licenseDocumentKey: "private/license-document-123",
      licenseExpiryDate: "2020-01-01"
    });

    expect(result.success).toBe(false);
  });
});

describe("Vehicle application validation", () => {
  it("accepts a valid vehicle", () => {
    const result = vehicleApplicationSchema.safeParse({
      vehicleNumber: "DL 01 AB 1234",
      vehicleModel: "Maruti Swift",
      vehicleType: "HATCHBACK",
      totalSeats: 5,
      rcDocumentKey: "private/rc-document-123"
    });

    expect(result.success).toBe(true);
  });

  it("rejects a vehicle with more than 12 seats", () => {
    const result = vehicleApplicationSchema.safeParse({
      vehicleNumber: "DL 01 AB 1234",
      vehicleModel: "Large Vehicle",
      vehicleType: "OTHER",
      totalSeats: 13,
      rcDocumentKey: "private/rc-document-123"
    });

    expect(result.success).toBe(false);
  });
});

describe("Admin review validation", () => {
  it("accepts approval without a rejection reason", () => {
    expect(
      reviewDecisionSchema.safeParse({ decision: "APPROVED" }).success
    ).toBe(true);
  });

  it("requires a reason for rejection", () => {
    expect(
      reviewDecisionSchema.safeParse({ decision: "REJECTED" }).success
    ).toBe(false);
  });

  it("accepts resubmission when a reason is supplied", () => {
    expect(
      reviewDecisionSchema.safeParse({
        decision: "RESUBMISSION_REQUIRED",
        rejectionReason: "Please upload a clearer document"
      }).success
    ).toBe(true);
  });
});
EOF

# 10. Syntax checks
echo "[10] Checking JavaScript syntax..."

find src -name "*.js" -print0 |
while IFS= read -r -d '' file; do
  node --check "$file"
  echo "PASS: $file"
done

# 11. Tests
echo "[11] Running existing automated tests..."
npm test -- --run

echo "======================================"
echo " DRIVER VERIFICATION SETUP COMPLETE"
echo "======================================"
