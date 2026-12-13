import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Trip from "../models/Trip.js";
import Message from "../models/Message.js";

async function assertTripMember(tripId, userId) {
    const trip = await Trip.findById(tripId).select("memberIds status").lean();
    if (!trip) {
        throw new AppError("Trip not found", StatusCodes.NOT_FOUND);
    }
    const isMember = trip.memberIds.some(id => id.toString() === userId.toString());
    if (!isMember) {
        throw new AppError("Only accepted trip members can access trip chat", StatusCodes.FORBIDDEN);
    }
    return trip;
}

export async function getTripMessages(tripId, userId, page = 1, limit = 50) {
    await assertTripMember(tripId, userId);

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
        Message.find({ tripId })
            .populate("senderId", "name isVerifiedStudent")
            .sort({ createdAt: 1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Message.countDocuments({ tripId })
    ]);

    return { items, total, page, limit };
}

export async function sendTripMessage(tripId, userId, text) {
    await assertTripMember(tripId, userId);

    const msg = await Message.create({
        tripId,
        senderId: userId,
        message: text,
        messageType: "TEXT"
    });

    return Message.findById(msg._id)
        .populate("senderId", "name isVerifiedStudent")
        .lean();
}
