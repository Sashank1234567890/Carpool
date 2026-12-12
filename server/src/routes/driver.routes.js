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
