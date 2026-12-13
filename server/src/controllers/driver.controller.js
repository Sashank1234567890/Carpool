import {
  driverApplicationSchema,
  vehicleApplicationSchema,
  cabUpdateSchema
} from "../validators/driver.validator.js";

import {
  submitDriverApplication,
  submitVehicleApplication,
  getDriverVerification,
  updateCabSettings,
  listOnlineCabs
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

export async function updateMyCab(req, res, next) {
  try {
    const data = cabUpdateSchema.parse(req.body);
    const cab = await updateCabSettings(req.user.id, req.params.cabId, data);

    res.json({
      success: true,
      message: "Cab updated",
      data: cab
    });
  } catch (error) {
    next(error);
  }
}

export async function getOnlineCabs(req, res, next) {
  try {
    const cabs = await listOnlineCabs();
    res.json({
      success: true,
      data: cabs
    });
  } catch (error) {
    next(error);
  }
}
