import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Trip from "../models/Trip.js";
import User from "../models/User.js";
import Block from "../models/Block.js";
import JoinRequest from "../models/JoinRequest.js";
import Notification from "../models/Notification.js";
import { matchTrips, haversineKm } from "./matching.service.js";
import { splitFareByMemberIds, splitFareWeighted } from "./fare.service.js";
import { getPublicMediaUrl } from "./storage.service.js";

const toGeoPoint = (input) => ({
    name: input.name,
    address: input.address || input.name,
    location: {
        type: "Point",
        coordinates: input.coordinates
    }
});

export async function getBlockedUserIds(userId) {
    const blocks = await Block.find({
        $or: [{ blockerId: userId }, { blockedUserId: userId }]
    }).lean();

    const ids = new Set();
    for (const b of blocks) {
        if (b.blockerId.toString() !== userId.toString()) ids.add(b.blockerId.toString());
        if (b.blockedUserId.toString() !== userId.toString()) ids.add(b.blockedUserId.toString());
    }
    return Array.from(ids);
}

const MAX_RIDES_PER_DAY = Number(process.env.MAX_RIDES_PER_DAY || 3);
const MIN_DEPARTURE_GAP_MIN = Number(process.env.MIN_DEPARTURE_GAP_MIN || 60);
const MAX_FARE_PER_KM = Number(process.env.MAX_FARE_PER_KM || 35);

export function computeMaxAllowedFare(pickupCoords, destCoords, totalSeats = 4) {
    if (!Array.isArray(pickupCoords) || !Array.isArray(destCoords)) return 50000;
    const distKm = haversineKm(pickupCoords, destCoords);
    return Math.max(1000, Math.ceil(distKm * MAX_FARE_PER_KM) * Math.max(1, totalSeats - 1));
}

async function assertDailyCarpoolLimits(ownerId, startsAt) {
    const dayStart = new Date(startsAt);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const sameDayTrips = await Trip.find({
        ownerId,
        status: { $in: ["OPEN", "FULL"] },
        startsAt: { $gte: dayStart, $lt: dayEnd }
    }).select("startsAt").lean();

    if (sameDayTrips.length >= MAX_RIDES_PER_DAY) {
        throw new AppError(`Carpooling limit: maximum ${MAX_RIDES_PER_DAY} published rides per day`, StatusCodes.TOO_MANY_REQUESTS);
    }

    const gapMs = MIN_DEPARTURE_GAP_MIN * 60 * 1000;
    const tooClose = sameDayTrips.some(
        (t) => Math.abs(new Date(t.startsAt).getTime() - new Date(startsAt).getTime()) < gapMs
    );
    if (tooClose) {
        throw new AppError(`Departures must be at least ${MIN_DEPARTURE_GAP_MIN} minutes apart`, StatusCodes.CONFLICT);
    }
}

export async function createTrip(owner, data) {
    if (data.studentsOnly && !owner.isVerifiedStudent) {
        throw new AppError("Only verified students can create a students-only trip", StatusCodes.FORBIDDEN);
    }

    const maxFare = computeMaxAllowedFare(data.pickup.coordinates, data.destination.coordinates, data.totalSeats);
    if (data.estimatedFare > maxFare) {
        throw new AppError(`Fare exceeds cost-sharing cap (max ₹${maxFare} for this distance)`, StatusCodes.BAD_REQUEST);
    }

    await assertDailyCarpoolLimits(owner._id, data.startsAt);

    const session = await mongoose.startSession();
    try {
        let createdTrip;
        await session.withTransaction(async () => {
            const tripId = new mongoose.Types.ObjectId();

            const lockedUser = await User.findOneAndUpdate(
                {
                    _id: owner._id,
                    acceptedTripWindows: {
                        $not: {
                            $elemMatch: {
                                startsAt: { $lt: data.endsAt },
                                endsAt: { $gt: data.startsAt }
                            }
                        }
                    }
                },
                {
                    $push: {
                        acceptedTripWindows: {
                            tripId,
                            startsAt: data.startsAt,
                            endsAt: data.endsAt
                        }
                    }
                },
                { session, returnDocument: "after" }
            );

            if (!lockedUser) {
                throw new AppError("You already have an overlapping trip in this time window", StatusCodes.CONFLICT);
            }

            const [trip] = await Trip.create([{
                _id: tripId,
                ownerId: owner._id,
                memberIds: [owner._id],
                pickup: toGeoPoint(data.pickup),
                destination: toGeoPoint(data.destination),
                stopovers: (data.stopovers || []).map(toGeoPoint),
                startsAt: data.startsAt,
                endsAt: data.endsAt,
                totalSeats: data.totalSeats,
                maxBookableSeats: data.totalSeats - 1,
                bookedSeats: 1,
                availableSeats: data.totalSeats - 1,
                luggageCapacity: data.luggageCapacity,
                bookedLuggage: 0,
                availableLuggage: data.luggageCapacity,
                estimatedFare: data.estimatedFare,
                bookingMode: data.bookingMode || "APPROVAL",
                sameGenderOnly: data.sameGenderOnly,
                studentsOnly: data.studentsOnly,
                pickupRules: { maxPickupDistance: data.maxPickupDistance || 15 },
                visibility: data.studentsOnly ? "COLLEGE_ONLY" : "PUBLIC",
                notes: data.notes,
                status: "OPEN"
            }], { session });

            createdTrip = trip;
        });

        return createdTrip;
    } finally {
        await session.endSession();
    }
}

export async function createReturnTrip(owner, sourceTripId, { startsAt, endsAt }) {
    const source = await Trip.findOne({ _id: sourceTripId, ownerId: owner._id }).lean();
    if (!source) {
        throw new AppError("Source trip not found", StatusCodes.NOT_FOUND);
    }

    // Stopovers are intentionally NOT copied on return rides per Section 19
    return createTrip(owner, {
        pickup: {
            name: source.destination.name,
            address: source.destination.address,
            coordinates: source.destination.location.coordinates
        },
        destination: {
            name: source.pickup.name,
            address: source.pickup.address,
            coordinates: source.pickup.location.coordinates
        },
        stopovers: [],
        startsAt,
        endsAt,
        totalSeats: source.totalSeats,
        luggageCapacity: source.luggageCapacity,
        estimatedFare: source.estimatedFare,
        bookingMode: source.bookingMode,
        sameGenderOnly: source.sameGenderOnly,
        studentsOnly: source.studentsOnly,
        maxPickupDistance: source.pickupRules?.maxPickupDistance || 15,
        notes: source.notes || ""
    });
}

export async function createMultiDateTrips(owner, data) {
    const durationMs = new Date(data.endsAt).getTime() - new Date(data.startsAt).getTime();
    const created = [];

    for (const dateObj of data.dates) {
        const startsAt = new Date(dateObj);
        const endsAt = new Date(startsAt.getTime() + durationMs);
        const trip = await createTrip(owner, {
            ...data,
            startsAt,
            endsAt
        });
        created.push(trip);
    }

    return created;
}

export async function searchTrips(user, query) {
    if (query.studentsOnly && !user.isVerifiedStudent) {
        throw new AppError("Students-only filter requires a verified student account", StatusCodes.FORBIDDEN);
    }

    const blockedUserIds = await getBlockedUserIds(user._id);
    const now = new Date();

    const candidates = await Trip.find({
        status: "OPEN",
        startsAt: { $gt: now },
        availableSeats: { $gte: query.seatsNeeded },
        availableLuggage: { $gte: query.bagsNeeded }
    })
        .populate("ownerId", "gender isVerifiedStudent profilePhoto photoStatus ratingAverage ratingCount")
        .populate("cabId", "vehicleModel color photos photoStatus")
        .lean();

    const normalized = candidates.map((t) => ({
        ...t,
        ownerId: t.ownerId?._id || t.ownerId,
        ownerGender: t.ownerId?.gender || null,
        ownerIsVerifiedStudent: Boolean(t.ownerId?.isVerifiedStudent),
        ownerAvatarUrl: getPublicMediaUrl(t.ownerId?.profilePhoto),
        ownerPhotoVerified: t.ownerId?.photoStatus === "APPROVED",
        ownerRatingAverage: t.ownerId?.ratingAverage || 0,
        ownerRatingCount: t.ownerId?.ratingCount || 0,
        cabMeta: t.cabId ? {
            vehicleModel: t.cabId.vehicleModel,
            color: t.cabId.color || "",
            photoUrl: getPublicMediaUrl((t.cabId.photos || []).find(p => p.isPrimary)?.key || t.cabId.photos?.[0]?.key),
            photoVerified: t.cabId.photoStatus === "APPROVED"
        } : null
    }));

    const pickupCoords =
        typeof query.pickupLng === "number" && typeof query.pickupLat === "number"
            ? [query.pickupLng, query.pickupLat]
            : null;
    const destCoords =
        typeof query.destLng === "number" && typeof query.destLat === "number"
            ? [query.destLng, query.destLat]
            : null;

    const matched = matchTrips(normalized, {
        destination: query.destination,
        pickup: query.pickup,
        pickupCoords,
        destCoords,
        maxRadiusKm: query.maxRadiusKm,
        startsAt: query.startsAt,
        endsAt: query.endsAt,
        seatsNeeded: query.seatsNeeded,
        bagsNeeded: query.bagsNeeded,
        studentsOnly: query.studentsOnly,
        searcherGender: user.gender,
        searcherIsStudent: Boolean(user.isVerifiedStudent),
        blockedUserIds
    });

    const total = matched.length;
    const startIdx = (query.page - 1) * query.limit;
    const paged = matched.slice(startIdx, startIdx + query.limit);

    // Browsing riders see only pickup area, destination, time, free seats, dynamic fare estimate, and match reason
    // — never live cab positions or rider/owner names.
    const items = paged.map(({ trip, score, overlapMinutes, pickupDistanceKm, isInBetween, isStudentHighlight, segmentFraction, reason }) => {
        const existingWeights = Array.from({ length: Math.max(1, trip.memberIds?.length || 1) }, () => 1);
        const dynamicShares = splitFareWeighted(trip.estimatedFare, [...existingWeights, segmentFraction]);
        const estimatedRiderFare = dynamicShares[dynamicShares.length - 1];

        return {
            id: trip._id,
            pickupArea: trip.pickup.name,
            destination: trip.destination.name,
            startsAt: trip.startsAt,
            endsAt: trip.endsAt,
            availableSeats: trip.availableSeats,
            availableLuggage: trip.availableLuggage,
            totalSeats: trip.totalSeats,
            estimatedFare: trip.estimatedFare,
            estimatedRiderFare,
            pickupDistanceKm,
            isInBetween,
            isStudentHighlight: Boolean(isStudentHighlight),
            studentsOnly: Boolean(trip.studentsOnly),
            sameGenderOnly: Boolean(trip.sameGenderOnly),
            driverAvatarUrl: trip.ownerAvatarUrl || null,
            photoVerified: Boolean(trip.ownerPhotoVerified),
            driverRatingAverage: trip.ownerRatingAverage || 0,
            driverRatingCount: trip.ownerRatingCount || 0,
            cab: trip.cabMeta || null,
            score,
            overlapMinutes,
            reason
        };
    });

    return { items, total, page: query.page, limit: query.limit };
}

export async function getTripDetails(viewer, tripId) {
    const trip = await Trip.findById(tripId)
        .populate("memberIds", "name gender profilePhoto photoStatus isVerifiedStudent")
        .populate("ownerId", "name gender profilePhoto photoStatus isVerifiedStudent")
        .populate("cabId", "vehicleModel vehicleType color vehicleNumber photos photoStatus")
        .lean();

    if (!trip) {
        throw new AppError("Trip not found", StatusCodes.NOT_FOUND);
    }

    const blockedIds = await getBlockedUserIds(viewer._id);
    const ownerIdStr = trip.ownerId._id.toString();
    if (blockedIds.includes(ownerIdStr)) {
        throw new AppError("Trip is unavailable", StatusCodes.FORBIDDEN);
    }

    if (trip.studentsOnly && !viewer.isVerifiedStudent) {
        throw new AppError("This trip is restricted to verified students", StatusCodes.FORBIDDEN);
    }

    const isMember = trip.memberIds.some(m => m._id.toString() === viewer._id.toString());
    const isOwner = ownerIdStr === viewer._id.toString();

    const members = trip.memberIds.map(m => ({
        id: m._id,
        name: m.name,
        isVerifiedStudent: Boolean(m.isVerifiedStudent),
        ...(isMember ? {
            avatarUrl: getPublicMediaUrl(m.profilePhoto),
            photoVerified: m.photoStatus === "APPROVED"
        } : {})
    }));

    const fareSplit = splitFareByMemberIds(
        trip.estimatedFare,
        trip.memberIds.map(m => m._id)
    );

    const hasBlockedMember = trip.memberIds.some(m => blockedIds.includes(m._id.toString()));

    let requests = [];
    if (isOwner) {
        requests = await JoinRequest.find({ tripId: trip._id })
            .populate("userId", "name gender isVerifiedStudent")
            .lean();
    }

    return {
        trip: {
            id: trip._id,
            ownerId: ownerIdStr,
            bookingId: trip.bookingId,
            pickup: trip.pickup,
            destination: trip.destination,
            startsAt: trip.startsAt,
            endsAt: trip.endsAt,
            totalSeats: trip.totalSeats,
            availableSeats: trip.availableSeats,
            availableLuggage: trip.availableLuggage,
            estimatedFare: trip.estimatedFare,
            sameGenderOnly: trip.sameGenderOnly,
            studentsOnly: trip.studentsOnly,
            notes: trip.notes,
            status: trip.status,
            cab: trip.cabId ? {
                vehicleModel: trip.cabId.vehicleModel,
                vehicleType: trip.cabId.vehicleType,
                color: trip.cabId.color || "",
                photoUrl: getPublicMediaUrl((trip.cabId.photos || [])[0]?.key),
                photoVerified: trip.cabId.photoStatus === "APPROVED",
                ...(isMember ? { vehicleNumber: trip.cabId.vehicleNumber } : {})
            } : null
        },
        isMember,
        isOwner,
        hasBlockedMember,
        members,
        fareSplit,
        requests
    };
}

export async function editTrip(owner, tripId, data) {
    if (data.studentsOnly && !owner.isVerifiedStudent) {
        throw new AppError("Only verified students can set students-only", StatusCodes.FORBIDDEN);
    }

    const trip = await Trip.findOne({ _id: tripId, ownerId: owner._id });
    if (!trip) {
        throw new AppError("Trip not found or not owned by you", StatusCodes.NOT_FOUND);
    }
    if (!["OPEN", "FULL"].includes(trip.status)) {
        throw new AppError("Cannot edit a cancelled or completed trip", StatusCodes.BAD_REQUEST);
    }

    if (typeof data.estimatedFare === "number") trip.estimatedFare = data.estimatedFare;
    if (typeof data.notes === "string") trip.notes = data.notes;
    if (typeof data.sameGenderOnly === "boolean") trip.sameGenderOnly = data.sameGenderOnly;
    if (typeof data.studentsOnly === "boolean") {
        trip.studentsOnly = data.studentsOnly;
        trip.visibility = data.studentsOnly ? "COLLEGE_ONLY" : "PUBLIC";
    }

    await trip.save();
    return trip;
}

export async function cancelTrip(ownerId, tripId) {
    const trip = await Trip.findOne({ _id: tripId, ownerId });
    if (!trip) {
        throw new AppError("Trip not found or not owned by you", StatusCodes.NOT_FOUND);
    }
    if (trip.status === "CANCELLED" || trip.status === "COMPLETED") {
        throw new AppError("Trip is already closed", StatusCodes.BAD_REQUEST);
    }

    trip.status = "CANCELLED";
    await trip.save();

    await User.updateMany(
        { _id: { $in: trip.memberIds } },
        { $pull: { acceptedTripWindows: { tripId: trip._id } } }
    );

    const pendingRequests = await JoinRequest.find({
        tripId: trip._id,
        status: "PENDING"
    }).lean();

    await JoinRequest.updateMany(
        { tripId: trip._id, status: "PENDING" },
        { $set: { status: "CANCELLED" } }
    );

    const notifyIds = new Set([
        ...trip.memberIds.map(id => id.toString()).filter(id => id !== ownerId.toString()),
        ...pendingRequests.map(r => r.userId.toString())
    ]);

    if (notifyIds.size > 0) {
        await Notification.insertMany(
            Array.from(notifyIds).map(userId => ({
                userId,
                type: "TRIP",
                title: "Trip Cancelled",
                message: `Trip to ${trip.destination.name} was cancelled by the owner.`,
                referenceId: trip._id
            }))
        );
    }

    return trip;
}

export async function listMyTrips(userId) {
    return Trip.find({
        $or: [{ ownerId: userId }, { memberIds: userId }]
    })
        .sort({ startsAt: -1 })
        .limit(50)
        .lean();
}

export async function listPublicFeed(user, { area = "" } = {}) {
    const blockedIds = await getBlockedUserIds(user._id);
    const now = new Date();
    const filter = {
        status: "OPEN",
        startsAt: { $gt: now },
        availableSeats: { $gte: 1 },
        ownerId: { $nin: blockedIds }
    };
    if (!user.isVerifiedStudent) {
        filter.studentsOnly = false;
    }

    const trips = await Trip.find(filter)
        .populate("ownerId", "name gender isVerifiedStudent profilePhoto photoStatus ratingAverage ratingCount")
        .populate("cabId", "vehicleModel color photos photoStatus")
        .sort({ startsAt: 1 })
        .limit(30)
        .lean();

    const needle = (area || "").trim().toLowerCase();

    return trips
        .filter((t) => {
            if (!needle) return true;
            const text = [
                t.pickup?.name,
                t.destination?.name,
                ...(t.stopovers || []).map((s) => s?.name)
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return text.includes(needle);
        })
        .map((t) => {
            const seatCount = Math.max(1, (t.memberIds?.length || 1) + 1);
            return {
                id: t._id,
                pickupArea: t.pickup?.name,
                destination: t.destination?.name,
                stopovers: (t.stopovers || []).map((s) => s.name),
                startsAt: t.startsAt,
                endsAt: t.endsAt,
                availableSeats: t.availableSeats,
                totalSeats: t.totalSeats,
                estimatedFare: t.estimatedFare,
                farePerSeat: Math.ceil((t.estimatedFare || 0) / seatCount),
                bookingMode: t.bookingMode || "APPROVAL",
                maxPickupDistance: t.pickupRules?.maxPickupDistance || 15,
                studentsOnly: Boolean(t.studentsOnly),
                ownerIsVerifiedStudent: Boolean(t.ownerId?.isVerifiedStudent),
                driverAvatarUrl: getPublicMediaUrl(t.ownerId?.profilePhoto),
                photoVerified: t.ownerId?.photoStatus === "APPROVED",
                driverRatingAverage: t.ownerId?.ratingAverage || 0,
                driverRatingCount: t.ownerId?.ratingCount || 0,
                cabMeta: t.cabId ? {
                    vehicleModel: t.cabId.vehicleModel,
                    color: t.cabId.color || "",
                    photoUrl: getPublicMediaUrl((t.cabId.photos || []).find((p) => p.isPrimary)?.key || t.cabId.photos?.[0]?.key),
                    photoVerified: t.cabId.photoStatus === "APPROVED"
                } : null
            };
        });
}
