import AppError from "../utils/AppError.js";
import { StatusCodes } from "http-status-codes";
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
    throw new AppError("Verified account required", StatusCodes.FORBIDDEN);
  }

  const existing = await DriverProfile.findOne({ userId });

  if (existing && existing.verificationStatus === "SUSPENDED") {
    throw new AppError("Suspended drivers cannot reapply", StatusCodes.FORBIDDEN);
  }

  if (existing && existing.verificationStatus === "APPROVED") {
    throw new AppError("Driver is already approved", StatusCodes.CONFLICT);
  }

  if (existing && existing.verificationStatus === "PENDING") {
    throw new AppError("Application is already pending", StatusCodes.CONFLICT);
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
    throw new AppError("Approved driving licence required first", StatusCodes.FORBIDDEN);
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
