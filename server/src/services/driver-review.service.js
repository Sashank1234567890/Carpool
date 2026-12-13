import AppError from "../utils/AppError.js";
import { StatusCodes } from "http-status-codes";
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { getPublicMediaUrl, getSignedPrivateUrl } from "./storage.service.js";

export async function listPendingApplications() {
  const [drivers, vehicles] = await Promise.all([
    DriverProfile.find({
      verificationStatus: { $in: ["PENDING", "RESUBMISSION_REQUIRED"] }
    }).populate("userId", "name email profilePhoto photoStatus").lean(),

    Cab.find({
      verificationStatus: { $in: ["PENDING", "RESUBMISSION_REQUIRED"] }
    }).populate("driverId", "name email profilePhoto photoStatus").lean()
  ]);

  const enrichedDrivers = await Promise.all(drivers.map(async (d) => ({
    ...d,
    profilePhotoUrl: getPublicMediaUrl(d.userId?.profilePhoto),
    licenseSignedUrl: d.licenseDocumentKey?.startsWith("private-docs/")
      ? await getSignedPrivateUrl(d.licenseDocumentKey, 300)
      : null
  })));

  const enrichedVehicles = await Promise.all(vehicles.map(async (v) => ({
    ...v,
    photoUrls: (v.photos || []).map((p) => ({
      key: p.key,
      url: getPublicMediaUrl(p.key),
      isPrimary: p.isPrimary
    })),
    rcSignedUrl: v.rcDocumentKey?.startsWith("private-docs/")
      ? await getSignedPrivateUrl(v.rcDocumentKey, 300)
      : null
  })));

  return { drivers: enrichedDrivers, vehicles: enrichedVehicles };
}

export async function reviewDriver(
  profileId,
  adminId,
  decision,
  reason
) {
  const existingProfile = await DriverProfile.findById(profileId).lean();
  if (!existingProfile) {
    throw new AppError("Driver application not found", StatusCodes.NOT_FOUND);
  }

  if (decision === "APPROVED") {
    const driverUser = await User.findById(existingProfile.userId).select("profilePhoto").lean();
    if (!driverUser?.profilePhoto) {
      throw new AppError("Driver profile photo is required before approval", StatusCodes.BAD_REQUEST);
    }
  }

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
    { returnDocument: "after", runValidators: true }
  );

  if (!profile) {
    throw new AppError("Application is not reviewable", StatusCodes.CONFLICT);
  }

  await User.updateOne(
    { _id: profile.userId },
    {
      $set: {
        photoStatus: decision,
        photoRejectionReason: reason || null,
        photoVerifiedAt: decision === "APPROVED" ? new Date() : null
      }
    }
  );

  await Notification.create({
    userId: profile.userId,
    type: "VERIFICATION",
    title: decision === "APPROVED" ? "Driver & Photo Approved" : "Driver Verification Update",
    message: decision === "APPROVED"
      ? "Your driver licence and profile photo are approved. Photo verified badge is active."
      : `Your driver verification status is ${decision}: ${reason || "Please re-upload required documents."}`,
    referenceId: profile._id
  });

  return profile;
}

export async function reviewVehicle(
  vehicleId,
  adminId,
  decision,
  reason
) {
  const existingCab = await Cab.findById(vehicleId).lean();
  if (!existingCab) {
    throw new AppError("Vehicle application not found", StatusCodes.NOT_FOUND);
  }

  if (decision === "APPROVED" && (!existingCab.photos || existingCab.photos.length === 0)) {
    throw new AppError("At least one clear car photo is required before approval", StatusCodes.BAD_REQUEST);
  }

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
        photoStatus: decision,
        rejectionReason: reason || null,
        reviewedBy: adminId,
        reviewedAt: new Date()
      }
    },
    { returnDocument: "after", runValidators: true }
  );

  if (!vehicle) {
    throw new AppError("Vehicle application is not reviewable", StatusCodes.CONFLICT);
  }

  await Notification.create({
    userId: vehicle.driverId,
    type: "VERIFICATION",
    title: decision === "APPROVED" ? "Cab & Photos Approved" : "Cab Verification Update",
    message: decision === "APPROVED"
      ? `Your ${vehicle.vehicleModel} (${vehicle.vehicleNumber}) and its photos are approved.`
      : `Your cab ${vehicle.vehicleModel} review status is ${decision}: ${reason || "Please upload clearer photos."}`,
    referenceId: vehicle._id
  });

  return vehicle;
}
