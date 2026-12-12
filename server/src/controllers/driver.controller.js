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
