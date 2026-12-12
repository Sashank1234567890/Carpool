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
