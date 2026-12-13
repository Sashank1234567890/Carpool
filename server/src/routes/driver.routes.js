import { Router } from "express";

import protect from "../middleware/auth.middleware.js";

import {
  applyAsDriver,
  addVehicle,
  myVerification,
  updateMyCab,
  getOnlineCabs,
  getNearbyCabs,
  getCabById
} from "../controllers/driver.controller.js";

const router = Router();

router.use(protect);

router.get("/cabs/online", getOnlineCabs);
router.get("/cabs/nearby", getNearbyCabs);
router.get("/cabs/:cabId", getCabById);
router.post("/apply", applyAsDriver);
router.post("/vehicles", addVehicle);
router.patch("/vehicles/:cabId", updateMyCab);
router.get("/me", myVerification);

export default router;
