import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Trip from "../models/Trip.js";
import User from "../models/User.js";
import JoinRequest from "../models/JoinRequest.js";
import Notification from "../models/Notification.js";
import { getBlockedUserIds } from "./trip.service.js";
import { splitFareByMemberIds } from "./fare.service.js";
import { validateRouteForJoin } from "./matching.service.js";
import { evictUserFromTripRooms } from "../sockets/index.js";

const CONCRETE_GENDERS = new Set(["MALE", "FEMALE", "OTHER"]);

export async function requestToJoin(
    user,
    tripId,
    bags = 0,
    { customPickup = "", customDrop = "", customPickupCoords = null, customDropCoords = null, message = "" } = {}
) {
    const trip = await Trip.findById(tripId).populate("ownerId", "gender");
    if (!trip || trip.status !== "OPEN") {
        throw new AppError("Trip is not open for joining", StatusCodes.BAD_REQUEST);
    }

    if (trip.startsAt <= new Date()) {
        throw new AppError("Cannot join a past trip", StatusCodes.BAD_REQUEST);
    }

    const ownerIdStr = trip.ownerId._id.toString();
    if (ownerIdStr === user._id.toString()) {
        throw new AppError("You cannot join your own trip", StatusCodes.BAD_REQUEST);
    }

    const blockedIds = await getBlockedUserIds(user._id);
    if (blockedIds.includes(ownerIdStr)) {
        throw new AppError("You cannot join this trip", StatusCodes.FORBIDDEN);
    }

    if (trip.studentsOnly && !user.isVerifiedStudent) {
        throw new AppError("This ride is restricted to verified students", StatusCodes.FORBIDDEN);
    }

    if (trip.sameGenderOnly && CONCRETE_GENDERS.has(trip.ownerId.gender)) {
        if (user.gender !== trip.ownerId.gender) {
            throw new AppError("This trip is restricted to the same gender as the owner", StatusCodes.FORBIDDEN);
        }
    }

    if (trip.availableSeats < 1 || trip.availableLuggage < bags) {
        throw new AppError("Not enough seats or luggage space available", StatusCodes.CONFLICT);
    }

    const routeCheck = validateRouteForJoin(trip, {
        customPickup,
        customDrop,
        customPickupCoords,
        customDropCoords
    });
    if (!routeCheck.ok) {
        throw new AppError(routeCheck.reason, StatusCodes.BAD_REQUEST);
    }

    const hasOverlap = (user.acceptedTripWindows || []).some(
        w => w.startsAt < trip.endsAt && w.endsAt > trip.startsAt
    );
    if (hasOverlap) {
        throw new AppError("You already have an accepted trip during this time", StatusCodes.CONFLICT);
    }

    const existing = await JoinRequest.findOne({ tripId: trip._id, userId: user._id });
    if (existing && existing.status === "PENDING") {
        throw new AppError("Join request already pending", StatusCodes.CONFLICT);
    }
    if (existing && existing.status === "ACCEPTED") {
        throw new AppError("You are already a member of this trip", StatusCodes.CONFLICT);
    }

    if (trip.bookingMode === "INSTANT") {
        const session = await mongoose.startSession();
        try {
            let instantReq;
            await session.withTransaction(async () => {
                const updatedTrip = await Trip.findOneAndUpdate(
                    {
                        _id: trip._id,
                        status: "OPEN",
                        availableSeats: { $gte: 1 },
                        availableLuggage: { $gte: bags },
                        memberIds: { $ne: user._id }
                    },
                    {
                        $inc: {
                            availableSeats: -1,
                            bookedSeats: 1,
                            availableLuggage: -bags,
                            bookedLuggage: bags
                        },
                        $addToSet: { memberIds: user._id }
                    },
                    { session, returnDocument: "after" }
                );

                if (!updatedTrip) {
                    throw new AppError("Trip is full or does not have enough seats/luggage", StatusCodes.CONFLICT);
                }
                if (updatedTrip.availableSeats === 0) {
                    updatedTrip.status = "FULL";
                    await updatedTrip.save({ session });
                }

                const updatedUser = await User.findOneAndUpdate(
                    {
                        _id: user._id,
                        acceptedTripWindows: {
                            $not: {
                                $elemMatch: {
                                    startsAt: { $lt: updatedTrip.endsAt },
                                    endsAt: { $gt: updatedTrip.startsAt }
                                }
                            }
                        }
                    },
                    {
                        $push: {
                            acceptedTripWindows: {
                                tripId: updatedTrip._id,
                                startsAt: updatedTrip.startsAt,
                                endsAt: updatedTrip.endsAt
                            }
                        }
                    },
                    { session, returnDocument: "after" }
                );

                if (!updatedUser) {
                    throw new AppError("You already have an overlapping accepted trip", StatusCodes.CONFLICT);
                }

                instantReq = await JoinRequest.findOneAndUpdate(
                    { tripId: trip._id, userId: user._id },
                    { $set: { bags, customPickup, message, status: "ACCEPTED" } },
                    { upsert: true, session, returnDocument: "after", runValidators: true }
                );

                await Notification.create([{
                    userId: trip.ownerId._id,
                    type: "TRIP",
                    title: "Instant Booking Confirmed",
                    message: `${user.name} instantly booked a seat on your ride to ${trip.destination.name}.`,
                    referenceId: trip._id
                }], { session });
            });
            return instantReq;
        } finally {
            await session.endSession();
        }
    }

    const joinRequest = await JoinRequest.findOneAndUpdate(
        { tripId: trip._id, userId: user._id },
        { $set: { bags, customPickup, message, status: "PENDING" } },
        { upsert: true, returnDocument: "after", runValidators: true }
    );

    const pickupNote = customPickup ? ` (pickup: ${customPickup})` : "";
    const msgNote = message ? ` — "${message}"` : "";

    await Notification.create({
        userId: trip.ownerId._id,
        type: "TRIP",
        title: "New Ride Request",
        message: `${user.name} requested to join your ride to ${trip.destination.name}${pickupNote}${msgNote}.`,
        referenceId: trip._id
    });

    return joinRequest;
}

export async function withdrawJoinRequest(userId, requestId) {
    const reqDoc = await JoinRequest.findOneAndUpdate(
        { _id: requestId, userId, status: "PENDING" },
        { $set: { status: "CANCELLED" } },
        { returnDocument: "after" }
    );
    if (!reqDoc) {
        throw new AppError("Pending join request not found", StatusCodes.NOT_FOUND);
    }
    return reqDoc;
}

export async function acceptJoinRequest(ownerId, requestId) {
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            const joinReq = await JoinRequest.findOne({
                _id: requestId,
                status: "PENDING"
            }).session(session);

            if (!joinReq) {
                throw new AppError("Pending join request not found", StatusCodes.NOT_FOUND);
            }

            const trip = await Trip.findOne({
                _id: joinReq.tripId,
                ownerId
            }).session(session);

            if (!trip) {
                throw new AppError("Trip not found or you are not the owner", StatusCodes.FORBIDDEN);
            }

            // Conditional single-operation seat + luggage lock on Trip
            const updatedTrip = await Trip.findOneAndUpdate(
                {
                    _id: trip._id,
                    status: "OPEN",
                    availableSeats: { $gte: 1 },
                    availableLuggage: { $gte: joinReq.bags },
                    memberIds: { $ne: joinReq.userId }
                },
                {
                    $inc: {
                        availableSeats: -1,
                        bookedSeats: 1,
                        availableLuggage: -joinReq.bags,
                        bookedLuggage: joinReq.bags
                    },
                    $addToSet: { memberIds: joinReq.userId }
                },
                { session, returnDocument: "after" }
            );

            if (!updatedTrip) {
                throw new AppError("Trip is full or does not have enough seats/luggage", StatusCodes.CONFLICT);
            }

            if (updatedTrip.availableSeats === 0) {
                updatedTrip.status = "FULL";
                await updatedTrip.save({ session });
            }

            // Guard against one user being accepted into overlapping trips simultaneously
            const updatedUser = await User.findOneAndUpdate(
                {
                    _id: joinReq.userId,
                    acceptedTripWindows: {
                        $not: {
                            $elemMatch: {
                                startsAt: { $lt: updatedTrip.endsAt },
                                endsAt: { $gt: updatedTrip.startsAt }
                            }
                        }
                    }
                },
                {
                    $push: {
                        acceptedTripWindows: {
                            tripId: updatedTrip._id,
                            startsAt: updatedTrip.startsAt,
                            endsAt: updatedTrip.endsAt
                        }
                    }
                },
                { session, returnDocument: "after" }
            );

            if (!updatedUser) {
                throw new AppError("Rider already has an overlapping accepted trip", StatusCodes.CONFLICT);
            }

            joinReq.status = "ACCEPTED";
            await joinReq.save({ session });

            await Notification.create([{
                userId: joinReq.userId,
                type: "TRIP",
                title: "Join Request Accepted",
                message: `Your request to join the trip to ${updatedTrip.destination.name} was accepted.`,
                referenceId: updatedTrip._id
            }], { session });

            result = { trip: updatedTrip, joinRequest: joinReq };
        });

        return result;
    } catch (error) {
        if (error?.codeName === "WriteConflict" || error?.errorLabels?.includes("TransientTransactionError")) {
            throw new AppError("Seat or trip window conflict; please retry", StatusCodes.CONFLICT);
        }
        throw error;
    } finally {
        await session.endSession();
    }
}

export async function rejectJoinRequest(ownerId, requestId) {
    const joinReq = await JoinRequest.findOne({ _id: requestId, status: "PENDING" });
    if (!joinReq) {
        throw new AppError("Pending join request not found", StatusCodes.NOT_FOUND);
    }

    const trip = await Trip.findOne({ _id: joinReq.tripId, ownerId });
    if (!trip) {
        throw new AppError("Trip not found or you are not the owner", StatusCodes.FORBIDDEN);
    }

    joinReq.status = "REJECTED";
    await joinReq.save();

    await Notification.create({
        userId: joinReq.userId,
        type: "TRIP",
        title: "Join Request Declined",
        message: `Your request to join the trip to ${trip.destination.name} was declined.`,
        referenceId: trip._id
    });

    return joinReq;
}

export async function leaveTrip(userId, tripId) {
    const session = await mongoose.startSession();
    try {
        let updatedTrip;
        let fareSplit;
        await session.withTransaction(async () => {
            const trip = await Trip.findById(tripId).session(session);
            if (!trip) {
                throw new AppError("Trip not found", StatusCodes.NOT_FOUND);
            }

            if (trip.ownerId.toString() === userId.toString()) {
                throw new AppError("Trip owner cannot leave; cancel the trip instead", StatusCodes.BAD_REQUEST);
            }

            const isMember = trip.memberIds.some(id => id.toString() === userId.toString());
            if (!isMember) {
                throw new AppError("You are not a member of this trip", StatusCodes.BAD_REQUEST);
            }

            const joinReq = await JoinRequest.findOne({
                tripId: trip._id,
                userId,
                status: "ACCEPTED"
            }).session(session);

            const bags = joinReq?.bags || 0;

            updatedTrip = await Trip.findOneAndUpdate(
                { _id: trip._id },
                {
                    $inc: {
                        availableSeats: 1,
                        bookedSeats: -1,
                        availableLuggage: bags,
                        bookedLuggage: -bags
                    },
                    $pull: { memberIds: userId },
                    $set: { status: "OPEN" }
                },
                { session, returnDocument: "after" }
            );

            await User.updateOne(
                { _id: userId },
                { $pull: { acceptedTripWindows: { tripId: trip._id } } },
                { session }
            );

            if (joinReq) {
                joinReq.status = "CANCELLED";
                await joinReq.save({ session });
            }

            fareSplit = splitFareByMemberIds(updatedTrip.estimatedFare, updatedTrip.memberIds);

            if (updatedTrip.memberIds.length > 0) {
                await Notification.insertMany(
                    updatedTrip.memberIds.map(memberId => ({
                        userId: memberId,
                        type: "TRIP",
                        title: "Member Left Trip",
                        message: `A member left the trip to ${updatedTrip.destination.name}. Updated fare share: ₹${fareSplit.perPersonMax}.`,
                        referenceId: updatedTrip._id
                    })),
                    { session }
                );
            }
        });

        await evictUserFromTripRooms(tripId, userId);
        return { trip: updatedTrip, fareSplit };
    } finally {
        await session.endSession();
    }
}
