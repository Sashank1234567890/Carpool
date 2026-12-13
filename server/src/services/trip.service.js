import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Trip from "../models/Trip.js";
import User from "../models/User.js";
import Block from "../models/Block.js";
import JoinRequest from "../models/JoinRequest.js";
import Notification from "../models/Notification.js";
import { matchTrips } from "./matching.service.js";
import { splitFareByMemberIds, splitFareWeighted } from "./fare.service.js";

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

export async function createTrip(owner, data) {
    if (data.studentsOnly && !owner.isVerifiedStudent) {
        throw new AppError("Only verified students can create a students-only trip", StatusCodes.FORBIDDEN);
    }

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
        .populate("ownerId", "gender isVerifiedStudent")
        .lean();

    const normalized = candidates.map((t) => ({
        ...t,
        ownerId: t.ownerId?._id || t.ownerId,
        ownerGender: t.ownerId?.gender || null,
        ownerIsVerifiedStudent: Boolean(t.ownerId?.isVerifiedStudent)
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
            score,
            overlapMinutes,
            reason
        };
    });

    return { items, total, page: query.page, limit: query.limit };
}

export async function getTripDetails(viewer, tripId) {
    const trip = await Trip.findById(tripId)
        .populate("memberIds", "name gender phone isVerifiedStudent")
        .populate("ownerId", "name gender isVerifiedStudent")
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
        ...(isMember ? { phone: m.phone || null } : {})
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
            status: trip.status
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
