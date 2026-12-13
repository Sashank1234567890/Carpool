import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import AppError from "../utils/AppError.js";
import Block from "../models/Block.js";
import Report from "../models/Report.js";
import Trip from "../models/Trip.js";
import Notification from "../models/Notification.js";

export const blockUserSchema = z.object({
    blockedUserId: z.string().regex(/^[a-f\d]{24}$/i),
    reason: z.string().trim().max(300).optional()
});

export const reportUserSchema = z.object({
    reportedUserId: z.string().regex(/^[a-f\d]{24}$/i),
    tripId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    bookingId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    category: z.enum([
        "HARASSMENT",
        "FAKE_PROFILE",
        "UNSAFE_DRIVING",
        "PAYMENT_DISPUTE",
        "INAPPROPRIATE_BEHAVIOUR",
        "OTHER"
    ]),
    description: z.string().trim().min(5).max(2000)
});

export async function blockUser(blockerId, { blockedUserId, reason }) {
    if (blockerId.toString() === blockedUserId.toString()) {
        throw new AppError("You cannot block yourself", StatusCodes.BAD_REQUEST);
    }

    const block = await Block.findOneAndUpdate(
        { blockerId, blockedUserId },
        { $set: { reason: reason || null } },
        { upsert: true, returnDocument: "after", runValidators: true }
    );

    // If both users are already in a shared open/full trip, flag it to both
    const sharedTrips = await Trip.find({
        status: { $in: ["OPEN", "FULL"] },
        memberIds: { $all: [blockerId, blockedUserId] }
    }).select("_id destination.name").lean();

    if (sharedTrips.length > 0) {
        const notifs = [];
        for (const t of sharedTrips) {
            notifs.push(
                {
                    userId: blockerId,
                    type: "SAFETY",
                    title: "Shared Trip Safety Alert",
                    message: `You share an active trip to ${t.destination.name} with a blocked user.`,
                    referenceId: t._id
                },
                {
                    userId: blockedUserId,
                    type: "SAFETY",
                    title: "Shared Trip Safety Alert",
                    message: `A member in your active trip to ${t.destination.name} has blocked you.`,
                    referenceId: t._id
                }
            );
        }
        await Notification.insertMany(notifs);
    }

    return { block, sharedTripCount: sharedTrips.length };
}

export async function unblockUser(blockerId, blockedUserId) {
    await Block.deleteOne({ blockerId, blockedUserId });
}

export async function listMyBlocks(blockerId) {
    return Block.find({ blockerId })
        .populate("blockedUserId", "name")
        .lean();
}

export async function createReport(reporterId, data) {
    if (reporterId.toString() === data.reportedUserId.toString()) {
        throw new AppError("You cannot report yourself", StatusCodes.BAD_REQUEST);
    }

    return Report.create({
        reporterId,
        reportedUserId: data.reportedUserId,
        tripId: data.tripId || null,
        bookingId: data.bookingId || null,
        category: data.category,
        description: data.description,
        status: "OPEN"
    });
}
