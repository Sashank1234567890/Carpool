import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import Trip from "../models/Trip.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import { getBlockedUserIds } from "./trip.service.js";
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
        Message.find({ tripId, isPreBookingInquiry: { $ne: true } })
            .populate("senderId", "name isVerifiedStudent")
            .sort({ createdAt: 1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Message.countDocuments({ tripId, isPreBookingInquiry: { $ne: true } })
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

/**
 * Pre-booking 1-to-1 inquiry thread (without needing an accepted booking).
 * Riders can send 1 question before booking; driver reply unlocks ongoing messages.
 */
export async function getPreBookingInquiries(tripId, userId) {
    const trip = await Trip.findById(tripId).select("ownerId status").lean();
    if (!trip) {
        throw new AppError("Trip not found", StatusCodes.NOT_FOUND);
    }

    const isOwner = trip.ownerId.toString() === userId.toString();
    const filter = isOwner
        ? { tripId, isPreBookingInquiry: true }
        : { tripId, isPreBookingInquiry: true, inquiryRiderId: userId };

    const items = await Message.find(filter)
        .populate("senderId", "name isVerifiedStudent")
        .populate("inquiryRiderId", "name isVerifiedStudent")
        .sort({ createdAt: 1 })
        .limit(100)
        .lean();

    return { items, isOwner };
}

export async function sendPreBookingInquiry(tripId, userId, text, targetRiderId = null) {
    const trip = await Trip.findById(tripId).select("ownerId status pickup destination").lean();
    if (!trip) {
        throw new AppError("Trip not found", StatusCodes.NOT_FOUND);
    }
    if (!["OPEN", "FULL"].includes(trip.status)) {
        throw new AppError("This trip is no longer accepting inquiries", StatusCodes.BAD_REQUEST);
    }

    const ownerIdStr = trip.ownerId.toString();
    const userIdStr = userId.toString();
    const isOwner = ownerIdStr === userIdStr;

    const blockedIds = await getBlockedUserIds(userId);
    const riderId = isOwner ? targetRiderId : userId;
    if (!riderId) {
        throw new AppError("Target rider is required when replying to an inquiry", StatusCodes.BAD_REQUEST);
    }
    const recipientId = isOwner ? riderId : trip.ownerId;
    if (blockedIds.includes(recipientId.toString())) {
        throw new AppError("Cannot message this user", StatusCodes.FORBIDDEN);
    }

    if (!isOwner) {
        const existingMsgs = await Message.find({
            tripId,
            isPreBookingInquiry: true,
            inquiryRiderId: userId
        }).select("senderId").lean();

        const hasDriverReplied = existingMsgs.some((m) => m.senderId.toString() === ownerIdStr);
        if (existingMsgs.length >= 1 && !hasDriverReplied) {
            throw new AppError(
                "You already sent a pre-booking question. Wait for the driver's reply to continue.",
                StatusCodes.TOO_MANY_REQUESTS
            );
        }
    }

    const leak = detectContactLeak(text);

    const msg = await Message.create({
        tripId,
        senderId: userId,
        receiverId: recipientId,
        inquiryRiderId: riderId,
        isPreBookingInquiry: true,
        message: text,
        messageType: "TEXT"
    });

    await Notification.create({
        userId: recipientId,
        type: "MESSAGE",
        title: isOwner ? "Driver replied to your question" : "New pre-booking question",
        message: isOwner
            ? `Driver replied to your question on ${trip.pickup?.name} → ${trip.destination?.name}`
            : `New pre-booking question on your ${trip.pickup?.name} → ${trip.destination?.name} ride`,
        relatedEntityId: trip._id
    });

    const populated = await Message.findById(msg._id)
        .populate("senderId", "name isVerifiedStudent")
        .populate("inquiryRiderId", "name isVerifiedStudent")
        .lean();

    return {
        ...populated,
        ...(leak.warning ? { contactWarning: leak.warning } : {})
    };
}
