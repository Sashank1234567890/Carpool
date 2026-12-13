import mongoose from "mongoose";
import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Booking from "../models/Booking.js";
import Cab from "../models/Cab.js";
import DriverProfile from "../models/DriverProfile.js";
import Trip from "../models/Trip.js";
import User from "../models/User.js";

const toGeoPoint = (input) => ({
    name: input.name,
    address: input.address || input.name,
    location: {
        type: "Point",
        coordinates: input.coordinates
    }
});

export async function createBooking(rider, data) {
    if (data.studentsOnly && !rider.isVerifiedStudent) {
        throw new AppError("Only verified students can create a students-only ride", StatusCodes.FORBIDDEN);
    }

    const cab = await Cab.findById(data.cabId);
    if (!cab || cab.verificationStatus !== "APPROVED" || cab.status !== "ACTIVE") {
        throw new AppError("Cab is not available", StatusCodes.NOT_FOUND);
    }

    if (!cab.isOnline) {
        throw new AppError("Cab is currently offline", StatusCodes.CONFLICT);
    }

    if (cab.driverId.toString() === rider._id.toString()) {
        throw new AppError("You cannot book your own cab", StatusCodes.BAD_REQUEST);
    }

    const driverApproved = await DriverProfile.exists({
        userId: cab.driverId,
        verificationStatus: "APPROVED"
    });
    if (!driverApproved) {
        throw new AppError("Driver is not approved", StatusCodes.FORBIDDEN);
    }

    if (data.seatsRequested > cab.totalSeats) {
        throw new AppError("Not enough seats in this cab", StatusCodes.BAD_REQUEST);
    }
    if (data.luggageRequested > cab.luggageCapacity) {
        throw new AppError("Not enough luggage capacity in this cab", StatusCodes.BAD_REQUEST);
    }

    return Booking.create({
        cabId: cab._id,
        driverId: cab.driverId,
        riderId: rider._id,
        pickup: toGeoPoint(data.pickup),
        drop: toGeoPoint(data.drop),
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        isShareable: data.isShareable,
        studentsOnly: data.isShareable ? data.studentsOnly : false,
        seatsRequested: data.seatsRequested,
        luggageRequested: data.luggageRequested,
        estimatedFare: cab.fare,
        status: "REQUESTED"
    });
}

export async function acceptBooking(driverId, bookingId) {
    const session = await mongoose.startSession();
    try {
        let acceptedBooking;
        await session.withTransaction(async () => {
            const booking = await Booking.findOne({
                _id: bookingId,
                driverId,
                status: "REQUESTED"
            }).session(session);

            if (!booking) {
                throw new AppError("Booking not found or already processed", StatusCodes.NOT_FOUND);
            }

            // Atomically lock the time window on DriverProfile so two concurrent accepts
            // for overlapping windows cannot both succeed.
            const lockedProfile = await DriverProfile.findOneAndUpdate(
                {
                    userId: driverId,
                    verificationStatus: "APPROVED",
                    activeBookingWindows: {
                        $not: {
                            $elemMatch: {
                                startsAt: { $lt: booking.endsAt },
                                endsAt: { $gt: booking.startsAt }
                            }
                        }
                    }
                },
                {
                    $push: {
                        activeBookingWindows: {
                            bookingId: booking._id,
                            startsAt: booking.startsAt,
                            endsAt: booking.endsAt
                        }
                    }
                },
                { session, returnDocument: "after" }
            );

            if (!lockedProfile) {
                throw new AppError("Driver already has an overlapping booking in this time window", StatusCodes.CONFLICT);
            }

            let tripId = null;
            if (booking.isShareable) {
                const cab = await Cab.findById(booking.cabId).session(session);
                const freeSeats = Math.max(0, cab.totalSeats - booking.seatsRequested);
                const freeLuggage = Math.max(0, cab.luggageCapacity - booking.luggageRequested);

                const [trip] = await Trip.create([{
                    ownerId: booking.riderId,
                    bookingId: booking._id,
                    driverId: booking.driverId,
                    cabId: booking.cabId,
                    memberIds: [booking.riderId],
                    pickup: booking.pickup,
                    destination: booking.drop,
                    startsAt: booking.startsAt,
                    endsAt: booking.endsAt,
                    totalSeats: cab.totalSeats,
                    maxBookableSeats: Math.max(1, cab.totalSeats - 1),
                    bookedSeats: booking.seatsRequested,
                    availableSeats: freeSeats,
                    luggageCapacity: cab.luggageCapacity,
                    bookedLuggage: booking.luggageRequested,
                    availableLuggage: freeLuggage,
                    estimatedFare: booking.estimatedFare,
                    studentsOnly: booking.studentsOnly,
                    visibility: booking.studentsOnly ? "COLLEGE_ONLY" : "PUBLIC",
                    status: freeSeats > 0 ? "OPEN" : "FULL"
                }], { session });

                tripId = trip._id;

                await User.updateOne(
                    { _id: booking.riderId },
                    {
                        $push: {
                            acceptedTripWindows: {
                                tripId: trip._id,
                                startsAt: booking.startsAt,
                                endsAt: booking.endsAt
                            }
                        }
                    },
                    { session }
                );
            }

            acceptedBooking = await Booking.findOneAndUpdate(
                { _id: booking._id, status: "REQUESTED" },
                { $set: { status: "ACCEPTED", tripId } },
                { session, returnDocument: "after" }
            );
        });

        return acceptedBooking;
    } catch (error) {
        if (error?.codeName === "WriteConflict" || error?.errorLabels?.includes("TransientTransactionError")) {
            throw new AppError("Driver already has an overlapping booking in this time window", StatusCodes.CONFLICT);
        }
        throw error;
    } finally {
        await session.endSession();
    }
}

const DRIVER_TRANSITIONS = {
    REQUESTED: ["REJECTED"],
    ACCEPTED: ["ARRIVING", "CANCELLED"],
    ARRIVING: ["ONGOING", "CANCELLED"],
    ONGOING: ["COMPLETED"]
};

export async function updateBookingStatus(actorId, bookingId, nextStatus, cancellationReason) {
    if (nextStatus === "ACCEPTED") {
        return acceptBooking(actorId, bookingId);
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
        throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
    }

    const isDriver = booking.driverId.toString() === actorId.toString();
    const isRider = booking.riderId.toString() === actorId.toString();

    if (!isDriver && !isRider) {
        throw new AppError("Not authorized to update this booking", StatusCodes.FORBIDDEN);
    }

    if (nextStatus === "CANCELLED" && isRider) {
        if (!["REQUESTED", "ACCEPTED", "ARRIVING"].includes(booking.status)) {
            throw new AppError("Booking cannot be cancelled in its current state", StatusCodes.BAD_REQUEST);
        }
    } else if (isDriver) {
        const allowed = DRIVER_TRANSITIONS[booking.status] || [];
        if (!allowed.includes(nextStatus)) {
            throw new AppError(`Cannot transition booking from ${booking.status} to ${nextStatus}`, StatusCodes.BAD_REQUEST);
        }
    } else {
        throw new AppError("Only the driver can perform this status update", StatusCodes.FORBIDDEN);
    }

    booking.status = nextStatus;
    if (nextStatus === "CANCELLED" && cancellationReason) {
        booking.cancellationReason = cancellationReason;
    }
    await booking.save();

    if (nextStatus === "COMPLETED" || nextStatus === "CANCELLED") {
        await DriverProfile.updateOne(
            { userId: booking.driverId },
            { $pull: { activeBookingWindows: { bookingId: booking._id } } }
        );
        if (booking.tripId) {
            await Trip.updateOne(
                { _id: booking.tripId },
                { $set: { status: nextStatus === "COMPLETED" ? "COMPLETED" : "CANCELLED" } }
            );
        }
    }

    return booking;
}

export async function shareAcceptedBooking(rider, bookingId, { studentsOnly = false, sameGenderOnly = false, notes = "" } = {}) {
    if (studentsOnly && !rider.isVerifiedStudent) {
        throw new AppError("Only verified students can create a students-only shared ride", StatusCodes.FORBIDDEN);
    }

    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            const booking = await Booking.findOne({
                _id: bookingId,
                riderId: rider._id,
                status: { $in: ["ACCEPTED", "ARRIVING"] }
            }).session(session);

            if (!booking) {
                throw new AppError("Accepted booking not found", StatusCodes.NOT_FOUND);
            }
            if (booking.tripId) {
                throw new AppError("This booking is already shared as a trip", StatusCodes.CONFLICT);
            }

            const cab = await Cab.findById(booking.cabId).session(session);
            const freeSeats = Math.max(0, cab.totalSeats - booking.seatsRequested);
            const freeLuggage = Math.max(0, cab.luggageCapacity - booking.luggageRequested);

            if (freeSeats < 1) {
                throw new AppError("No free seats left in this cab to share", StatusCodes.BAD_REQUEST);
            }

            const [trip] = await Trip.create([{
                ownerId: booking.riderId,
                bookingId: booking._id,
                driverId: booking.driverId,
                cabId: booking.cabId,
                memberIds: [booking.riderId],
                pickup: booking.pickup,
                destination: booking.drop,
                startsAt: booking.startsAt,
                endsAt: booking.endsAt,
                totalSeats: cab.totalSeats,
                maxBookableSeats: Math.max(1, cab.totalSeats - 1),
                bookedSeats: booking.seatsRequested,
                availableSeats: freeSeats,
                luggageCapacity: cab.luggageCapacity,
                bookedLuggage: booking.luggageRequested,
                availableLuggage: freeLuggage,
                estimatedFare: booking.estimatedFare,
                studentsOnly,
                sameGenderOnly,
                notes,
                visibility: studentsOnly ? "COLLEGE_ONLY" : "PUBLIC",
                status: "OPEN"
            }], { session });

            booking.isShareable = true;
            booking.studentsOnly = studentsOnly;
            booking.tripId = trip._id;
            await booking.save({ session });

            await User.updateOne(
                { _id: booking.riderId },
                {
                    $push: {
                        acceptedTripWindows: {
                            tripId: trip._id,
                            startsAt: booking.startsAt,
                            endsAt: booking.endsAt
                        }
                    }
                },
                { session }
            );

            result = { booking, trip };
        });

        return result;
    } finally {
        await session.endSession();
    }
}

export async function listMyBookings(userId) {
    return Booking.find({
        $or: [{ riderId: userId }, { driverId: userId }]
    })
        .sort({ startsAt: -1 })
        .limit(50)
        .lean();
}

export async function getExactBookingLocation(viewer, bookingId) {
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) {
        throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
    }

    const viewerId = viewer._id.toString();
    const isAdmin = viewer.roles?.includes("ADMIN");
    const isDriver = booking.driverId.toString() === viewerId;
    const isRider = booking.riderId.toString() === viewerId;

    let isTripMember = false;
    if (booking.tripId && !isDriver && !isRider && !isAdmin) {
        const trip = await Trip.findById(booking.tripId).select("memberIds").lean();
        isTripMember = Boolean(trip?.memberIds?.some(id => id.toString() === viewerId));
    }

    if (!isAdmin && !isDriver && !isRider && !isTripMember) {
        throw new AppError("Not authorized to view live cab location", StatusCodes.FORBIDDEN);
    }

    if (!["ACCEPTED", "ARRIVING", "ONGOING"].includes(booking.status)) {
        return { cabId: booking.cabId, location: null, lastLocationAt: null };
    }

    const cab = await Cab.findById(booking.cabId).select("isOnline location lastLocationAt").lean();
    if (!cab || !cab.isOnline) {
        return { cabId: booking.cabId, location: null, lastLocationAt: null };
    }

    return {
        cabId: cab._id,
        location: cab.location || null,
        lastLocationAt: cab.lastLocationAt || null
    };
}
