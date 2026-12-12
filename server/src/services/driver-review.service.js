import AppError from "../utils/AppError.js";
import { StatusCodes } from "http-status-codes";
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
    throw new AppError(
      exists ? "Application is not reviewable" : "Driver application not found",
      exists ? StatusCodes.CONFLICT : StatusCodes.NOT_FOUND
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
    throw new AppError(
      exists ? "Vehicle application is not reviewable" : "Vehicle application not found",
      exists ? StatusCodes.CONFLICT : StatusCodes.NOT_FOUND
    );
  }

  return vehicle;
}
