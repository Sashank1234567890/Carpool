import { Server } from "socket.io";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import Cab from "../models/Cab.js";
import Booking from "../models/Booking.js";
import Trip from "../models/Trip.js";
import { sendTripMessage } from "../services/chat.service.js";
import { runWithTenant } from "../context/tenantContext.js";

let ioInstance = null;

export function getIO() {
    return ioInstance;
}

export async function evictUserFromTripRooms(tripId, userId) {
    if (!ioInstance) return;
    const sockets = await ioInstance.in(`user:${userId.toString()}`).fetchSockets();
    for (const s of sockets) {
        s.leave(`chat:${tripId.toString()}`);
        s.leave(`trip:${tripId.toString()}`);
    }
}

export async function disconnectUserSockets(userId) {
    if (!ioInstance) return;
    const sockets = await ioInstance.in(`user:${userId.toString()}`).fetchSockets();
    for (const s of sockets) {
        s.disconnect(true);
    }
}

function parseCookies(cookieHeader = "") {
    const out = {};
    for (const part of cookieHeader.split(";")) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const k = part.slice(0, idx).trim();
        const v = decodeURIComponent(part.slice(idx + 1).trim());
        out[k] = v;
    }
    return out;
}

export function attachSockets(httpServer) {
    const io = new Server(httpServer, {
        cors: {
            origin: process.env.CLIENT_URL || "http://localhost:5173",
            credentials: true
        }
    });

    io.use(async (socket, next) => {
        try {
            const cookies = parseCookies(socket.handshake.headers?.cookie || "");
            const cookieName = process.env.COOKIE_NAME || "cabpool_token";
            const token = cookies[cookieName];

            if (!token) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.sub).setOptions({ skipTenantFilter: true });
            if (!user || user.isDeleted || user.suspendedAt) {
                return next(new Error("Account unavailable"));
            }

            socket.user = user;
            socket.tenantId = user.tenantId?.toString() || null;
            return next();
        } catch {
            return next(new Error("Invalid authentication"));
        }
    });

    io.on("connection", (socket) => {
        const userId = socket.user._id.toString();
        socket.join(`user:${userId}`);
        socket.join(`tenant:${socket.tenantId || "public"}`);

        const sameTenant = (doc) => !socket.tenantId || !doc?.tenantId || doc.tenantId.toString() === socket.tenantId;

        if (socket.user.roles?.some((r) => ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"].includes(r))) {
            socket.join(`admin:reports:${socket.tenantId || "public"}`);
        }

        // Subscribe to exact live cab location for a Trip (accepted members, driver, or admin only)
        socket.on("trip:subscribe-location", async ({ tripId }, ack) => {
            try {
                const trip = await Trip.findById(tripId).lean();
                if (!trip || !sameTenant(trip)) return ack?.({ ok: false, message: "Trip not found" });

                const isMember = trip.memberIds.some(id => id.toString() === userId);
                const isDriver = trip.driverId?.toString() === userId;
                const isAdmin = socket.user.roles?.includes("ADMIN");

                if (!isMember && !isDriver && !isAdmin) {
                    return ack?.({ ok: false, message: "Unauthorized" });
                }

                socket.join(`trip:${tripId}`);
                return ack?.({ ok: true });
            } catch {
                return ack?.({ ok: false, message: "Failed to subscribe" });
            }
        });

        // Subscribe to exact live cab location for a Booking (rider, driver, or admin only)
        socket.on("booking:subscribe-location", async ({ bookingId }, ack) => {
            try {
                const booking = await Booking.findById(bookingId).lean();
                if (!booking || !sameTenant(booking)) return ack?.({ ok: false, message: "Booking not found" });

                const isRider = booking.riderId.toString() === userId;
                const isDriver = booking.driverId.toString() === userId;
                const isAdmin = socket.user.roles?.includes("ADMIN");

                if (!isRider && !isDriver && !isAdmin) {
                    return ack?.({ ok: false, message: "Unauthorized" });
                }

                socket.join(`booking:${bookingId}`);
                return ack?.({ ok: true });
            } catch {
                return ack?.({ ok: false, message: "Failed to subscribe" });
            }
        });

        // Driver pushes exact live coordinates; broadcast ONLY to authorized active rooms
        socket.on("driver:location", async ({ cabId, lng, lat }, ack) => {
            try {
                if (typeof lng !== "number" || typeof lat !== "number" || lng < -180 || lng > 180 || lat < -90 || lat > 90) {
                    return ack?.({ ok: false, message: "Invalid coordinates" });
                }

                const cab = await Cab.findOneAndUpdate(
                    {
                        _id: cabId,
                        driverId: socket.user._id,
                        isOnline: true,
                        verificationStatus: "APPROVED",
                        status: "ACTIVE"
                    },
                    {
                        $set: {
                            location: { type: "Point", coordinates: [lng, lat] },
                            lastLocationAt: new Date()
                        }
                    },
                    { returnDocument: "after" }
                );

                if (!cab) {
                    return ack?.({ ok: false, message: "Online approved cab not found" });
                }

                const payload = {
                    cabId: cab._id.toString(),
                    coordinates: [lng, lat],
                    updatedAt: cab.lastLocationAt.toISOString()
                };

                const activeBookings = await Booking.find({
                    cabId: cab._id,
                    status: { $in: ["ACCEPTED", "ARRIVING", "ONGOING"] }
                }).select("_id tripId").lean();

                socket.emit("cab:location", payload);
                io.to("admin:reports").emit("cab:location", payload);

                for (const b of activeBookings) {
                    io.to(`booking:${b._id.toString()}`).emit("cab:location", payload);
                    if (b.tripId) {
                        io.to(`trip:${b.tripId.toString()}`).emit("cab:location", payload);
                    }
                }

                return ack?.({ ok: true });
            } catch {
                return ack?.({ ok: false, message: "Location update failed" });
            }
        });

        // Trip chat room join (accepted members only)
        socket.on("trip:join-chat", async ({ tripId }, ack) => {
            try {
                const trip = await Trip.findById(tripId).select("memberIds tenantId").lean();
                if (!trip || !sameTenant(trip) || !trip.memberIds.some(id => id.toString() === userId)) {
                    return ack?.({ ok: false, message: "Unauthorized" });
                }
                socket.join(`chat:${tripId}`);
                return ack?.({ ok: true });
            } catch {
                return ack?.({ ok: false, message: "Failed to join chat" });
            }
        });

        // Trip chat message send (accepted members only)
        socket.on("trip:send-message", async ({ tripId, message }, ack) => {
            try {
                if (!message || typeof message !== "string" || !message.trim()) {
                    return ack?.({ ok: false, message: "Message cannot be empty" });
                }
                const saved = await runWithTenant(
                    { tenantId: socket.user.tenantId },
                    () => sendTripMessage(tripId, socket.user._id, message.trim().slice(0, 2000))
                );
                io.to(`chat:${tripId}`).emit("chat:message", saved);
                return ack?.({ ok: true, data: saved });
            } catch (err) {
                return ack?.({ ok: false, message: err.message || "Send failed" });
            }
        });

        // Private in-app WebRTC audio call signaling (no phone numbers shared)
        const verifyTripParticipants = async (tripId, targetUserId) => {
            const trip = await Trip.findById(tripId).select("memberIds driverId tenantId").lean();
            if (!trip || !sameTenant(trip)) return false;
            const allowed = new Set(trip.memberIds.map(id => id.toString()));
            if (trip.driverId) allowed.add(trip.driverId.toString());
            return allowed.has(userId) && allowed.has(String(targetUserId));
        };

        socket.on("call:offer", async ({ tripId, targetUserId, offer }, ack) => {
            try {
                if (!(await verifyTripParticipants(tripId, targetUserId))) {
                    return ack?.({ ok: false, message: "Unauthorized" });
                }
                io.to(`user:${targetUserId}`).emit("call:offer", {
                    tripId,
                    fromUserId: userId,
                    fromName: socket.user.name,
                    offer
                });
                return ack?.({ ok: true });
            } catch {
                return ack?.({ ok: false, message: "Call offer failed" });
            }
        });

        socket.on("call:answer", async ({ tripId, targetUserId, answer }, ack) => {
            try {
                if (!(await verifyTripParticipants(tripId, targetUserId))) {
                    return ack?.({ ok: false, message: "Unauthorized" });
                }
                io.to(`user:${targetUserId}`).emit("call:answer", {
                    tripId,
                    fromUserId: userId,
                    answer
                });
                return ack?.({ ok: true });
            } catch {
                return ack?.({ ok: false, message: "Call answer failed" });
            }
        });

        socket.on("call:ice", async ({ tripId, targetUserId, candidate }) => {
            try {
                if (!(await verifyTripParticipants(tripId, targetUserId))) return;
                io.to(`user:${targetUserId}`).emit("call:ice", {
                    tripId,
                    fromUserId: userId,
                    candidate
                });
            } catch {
                // ignore transient ICE errors
            }
        });

        socket.on("call:end", ({ tripId, targetUserId }) => {
            if (!targetUserId) return;
            io.to(`user:${targetUserId}`).emit("call:end", {
                tripId,
                fromUserId: userId
            });
        });
    });

    ioInstance = io;
    return io;
}
