import AppError from "../utils/AppError.js";
import { StatusCodes } from "http-status-codes";
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import User from "../models/User.js";
import Review from "../models/Review.js";
import Booking from "../models/Booking.js";
import Trip from "../models/Trip.js";
import { getPublicMediaUrl } from "./storage.service.js";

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

/**
 * Fuzz coordinates to ~400m precision for browsing riders so exact
 * driver location is never exposed before an accepted booking/trip.
 */
export function fuzzCoordinates([lng, lat]) {
  const step = 0.004;
  return [
    Math.round(lng / step) * step,
    Math.round(lat / step) * step
  ];
}

export async function updateCabSettings(userId, cabId, data) {
  const profile = await DriverProfile.findOne({
    userId,
    verificationStatus: "APPROVED"
  });

  if (!profile) {
    throw new AppError("Approved driver profile required", StatusCodes.FORBIDDEN);
  }

  const cab = await Cab.findOne({ _id: cabId, driverId: userId });
  if (!cab) {
    throw new AppError("Cab not found", StatusCodes.NOT_FOUND);
  }

  if (data.isOnline === true && (cab.verificationStatus !== "APPROVED" || cab.status !== "ACTIVE")) {
    throw new AppError("Cab must be approved and active before going online", StatusCodes.FORBIDDEN);
  }

  const update = { $set: {} };
  if (typeof data.fare === "number") {
    update.$set.fare = data.fare;
  }

  if (data.isOnline === false) {
    update.$set.isOnline = false;
    update.$set.lastLocationAt = null;
    update.$unset = { location: "" };
  } else if (data.isOnline === true) {
    update.$set.isOnline = true;
    if (typeof data.lng === "number" && typeof data.lat === "number") {
      update.$set.location = { type: "Point", coordinates: [data.lng, data.lat] };
      update.$set.lastLocationAt = new Date();
    }
  } else if (typeof data.lng === "number" && typeof data.lat === "number" && cab.isOnline) {
    update.$set.location = { type: "Point", coordinates: [data.lng, data.lat] };
    update.$set.lastLocationAt = new Date();
  }

  return Cab.findByIdAndUpdate(cabId, update, { returnDocument: "after", runValidators: true });
}

export async function listOnlineCabs(filters = {}) {
  const query = {
    isOnline: true,
    verificationStatus: "APPROVED",
    status: "ACTIVE"
  };

  if (filters.vehicleType && ["HATCHBACK", "SEDAN", "SUV", "OTHER"].includes(filters.vehicleType)) {
    query.vehicleType = filters.vehicleType;
  }
  if (filters.area) {
    query.areaName = { $regex: filters.area.trim(), $options: "i" };
  }

  const cabs = await Cab.find(query)
    .populate("driverId", "name profilePhoto photoStatus ratingAverage ratingCount")
    .select("vehicleModel vehicleType color photos photoStatus totalSeats luggageCapacity fare areaName isOnline location lastLocationAt driverId")
    .lean();

  return cabs.map((cab) => {
    const primary = (cab.photos || []).find((p) => p.isPrimary) || cab.photos?.[0];
    return {
      id: cab._id,
      vehicleModel: cab.vehicleModel,
      vehicleType: cab.vehicleType,
      color: cab.color || "",
      photoUrl: getPublicMediaUrl(primary?.key),
      photoVerified: cab.photoStatus === "APPROVED",
      totalSeats: cab.totalSeats,
      luggageCapacity: cab.luggageCapacity,
      fare: cab.fare,
      areaName: cab.areaName || "Delhi NCR",
      driver: {
        name: cab.driverId?.name || "Verified Driver",
        avatarUrl: getPublicMediaUrl(cab.driverId?.profilePhoto),
        photoVerified: cab.driverId?.photoStatus === "APPROVED",
        ratingAverage: cab.driverId?.ratingAverage || 0,
        ratingCount: cab.driverId?.ratingCount || 0
      },
      approximateLocation: cab.location?.coordinates?.length === 2
        ? { type: "Point", coordinates: fuzzCoordinates(cab.location.coordinates) }
        : null
    };
  });
}

export async function getCabDetails(cabId, viewer = null) {
  const cab = await Cab.findOne({
    _id: cabId,
    verificationStatus: "APPROVED",
    status: "ACTIVE"
  })
    .populate("driverId", "name profilePhoto photoStatus ratingAverage ratingCount createdAt")
    .select("vehicleModel vehicleType color photos photoStatus vehicleNumber totalSeats luggageCapacity fare areaName isOnline location driverId")
    .lean();

  if (!cab) {
    throw new AppError("Cab not found", StatusCodes.NOT_FOUND);
  }

  let canSeeNumberPlate = false;
  if (viewer) {
    const viewerId = viewer._id.toString();
    const isDriver = cab.driverId?._id?.toString() === viewerId;
    const isAdmin = viewer.roles?.includes("ADMIN");
    if (isDriver || isAdmin) {
      canSeeNumberPlate = true;
    } else {
      const [acceptedBooking, acceptedTrip] = await Promise.all([
        Booking.exists({
          cabId: cab._id,
          riderId: viewer._id,
          status: { $in: ["ACCEPTED", "ARRIVING", "ONGOING", "COMPLETED"] }
        }),
        Trip.exists({
          cabId: cab._id,
          memberIds: viewer._id
        })
      ]);
      canSeeNumberPlate = Boolean(acceptedBooking || acceptedTrip);
    }
  }

  const reviews = cab.driverId?._id
    ? await Review.find({ reviewedUserId: cab.driverId._id })
        .populate("reviewerId", "name isVerifiedStudent")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    : [];

  return {
    cab: {
      id: cab._id,
      vehicleModel: cab.vehicleModel,
      vehicleType: cab.vehicleType,
      color: cab.color || "",
      photos: (cab.photos || []).map((p) => ({
        key: p.key,
        url: getPublicMediaUrl(p.key),
        isPrimary: p.isPrimary
      })),
      photoVerified: cab.photoStatus === "APPROVED",
      ...(canSeeNumberPlate ? { vehicleNumber: cab.vehicleNumber } : {}),
      totalSeats: cab.totalSeats,
      luggageCapacity: cab.luggageCapacity,
      fare: cab.fare,
      areaName: cab.areaName || "Delhi NCR",
      isOnline: cab.isOnline,
      approximateLocation: cab.location?.coordinates?.length === 2
        ? { type: "Point", coordinates: fuzzCoordinates(cab.location.coordinates) }
        : null
    },
    driver: {
      id: cab.driverId?._id,
      name: cab.driverId?.name || "Verified Driver",
      avatarUrl: getPublicMediaUrl(cab.driverId?.profilePhoto),
      photoVerified: cab.driverId?.photoStatus === "APPROVED",
      ratingAverage: cab.driverId?.ratingAverage || 0,
      ratingCount: cab.driverId?.ratingCount || 0,
      memberSince: cab.driverId?.createdAt
    },
    reviews
  };
}

export async function listNearbyCabs(lng, lat, maxDistanceMeters = 5000) {
  const cabs = await Cab.find({
    isOnline: true,
    verificationStatus: "APPROVED",
    status: "ACTIVE",
    location: {
      $near: {
        $geometry: { type: "Point", coordinates: [lng, lat] },
        $maxDistance: maxDistanceMeters
      }
    }
  })
    .populate("driverId", "name ratingAverage ratingCount")
    .select("vehicleModel vehicleType totalSeats luggageCapacity fare areaName location driverId")
    .limit(30)
    .lean();

  return cabs.map((cab) => ({
    id: cab._id,
    vehicleModel: cab.vehicleModel,
    vehicleType: cab.vehicleType,
    totalSeats: cab.totalSeats,
    luggageCapacity: cab.luggageCapacity,
    fare: cab.fare,
    areaName: cab.areaName || "Delhi NCR",
    driver: {
      name: cab.driverId?.name || "Verified Driver",
      ratingAverage: cab.driverId?.ratingAverage || 0,
      ratingCount: cab.driverId?.ratingCount || 0
    },
    approximateLocation: cab.location?.coordinates?.length === 2
      ? { type: "Point", coordinates: fuzzCoordinates(cab.location.coordinates) }
      : null
  }));
}
