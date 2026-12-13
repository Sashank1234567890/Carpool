import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Trip from "../models/Trip.js";
import Message from "../models/Message.js";
import { detectContactLeak } from "../utils/contactGuard.js";

const CHAT_LOCK_HOURS = Number(process.env.CHAT_READONLY_AFTER_HOURS || 48);

function isTripChatReadOnly(trip) {
    if (!trip.endsAt) return false;
    const lockAt = new Date(trip.endsAt).getTime() + CHAT_LOCK_HOURS * 3600 * 1000;
    return Date.now() > lockAt;
}

async function assertTripMember(tripId, userId) {
    const trip = await Trip.findById(tripId).select("memberIds status endsAt").lean();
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
    const trip = await assertTripMember(tripId, userId);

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

    return { items, total, page, limit, isReadOnly: isTripChatReadOnly(trip) };
}

export async function sendTripMessage(tripId, userId, text) {
    const trip = await assertTripMember(tripId, userId);

    if (isTripChatReadOnly(trip)) {
        throw new AppError(
            `Conversation is read-only ${CHAT_LOCK_HOURS} hours after trip completion`,
            StatusCodes.FORBIDDEN
        );
    }

    const leak = detectContactLeak(text);

    const msg = await Message.create({
        tripId,
        senderId: userId,
        message: text,
        messageType: "TEXT"
    });

    const populated = await Message.findById(msg._id)
        .populate("senderId", "name isVerifiedStudent")
        .lean();

    return {
        ...populated,
        ...(leak.warning ? { contactWarning: leak.warning } : {})
    };
}
