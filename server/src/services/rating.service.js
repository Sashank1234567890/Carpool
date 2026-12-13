import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import AppError from "../utils/AppError.js";
import Review from "../models/Review.js";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";

export const createReviewSchema = z.object({
    reviewedUserId: z.string().regex(/^[a-f\d]{24}$/i),
    tripId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    bookingId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional().default("")
}).refine(
    d => Boolean(d.tripId || d.bookingId),
    { message: "tripId or bookingId is required" }
);

export async function submitReview(reviewerId, data) {
    if (reviewerId.toString() === data.reviewedUserId.toString()) {
        throw new AppError("You cannot rate yourself", StatusCodes.BAD_REQUEST);
    }

    let verifiedRide = false;

    if (data.tripId) {
        const trip = await Trip.findById(data.tripId).lean();
        if (trip && trip.status === "COMPLETED") {
            const participants = new Set(trip.memberIds.map(id => id.toString()));
            if (trip.driverId) participants.add(trip.driverId.toString());
            verifiedRide = participants.has(reviewerId.toString()) && participants.has(data.reviewedUserId);
        }
    }

    if (!verifiedRide && data.bookingId) {
        const booking = await Booking.findById(data.bookingId).lean();
        if (booking && booking.status === "COMPLETED") {
            const participants = new Set([booking.riderId.toString(), booking.driverId.toString()]);
            verifiedRide = participants.has(reviewerId.toString()) && participants.has(data.reviewedUserId);
        }
    }

    if (!verifiedRide) {
        throw new AppError("You can only rate users after completing a shared trip or booking together", StatusCodes.FORBIDDEN);
    }

    const review = await Review.create({
        tripId: data.tripId || null,
        bookingId: data.bookingId || null,
        reviewerId,
        reviewedUserId: data.reviewedUserId,
        rating: data.rating,
        comment: data.comment
    });

    const stats = await Review.aggregate([
        { $match: { reviewedUserId: review.reviewedUserId } },
        { $group: { _id: "$reviewedUserId", avg: { $avg: "$rating" }, count: { $sum: 1 } } }
    ]);

    if (stats[0]) {
        await User.updateOne(
            { _id: review.reviewedUserId },
            {
                $set: {
                    ratingAverage: Number(stats[0].avg.toFixed(2)),
                    ratingCount: stats[0].count
                }
            }
        );
    }

    return review;
}

export async function listUserReviews(userId) {
    const [user, reviews] = await Promise.all([
        User.findById(userId).select("name ratingAverage ratingCount isVerifiedStudent").lean(),
        Review.find({ reviewedUserId: userId })
            .populate("reviewerId", "name isVerifiedStudent")
            .sort({ createdAt: -1 })
            .limit(20)
            .lean()
    ]);

    if (!user) {
        throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }

    return { user, reviews };
}
