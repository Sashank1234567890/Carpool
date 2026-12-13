import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { rateLimit } from "express-rate-limit";

import protect from "../middleware/auth.middleware.js";
import { assertWithinPlanLimit } from "../services/tenant.service.js";
import {
    createTripSchema,
    multiDateTripSchema,
    editTripSchema,
    searchTripsSchema,
    joinTripSchema
} from "../validators/trip.validator.js";
import {
    createTrip,
    createReturnTrip,
    createMultiDateTrips,
    searchTrips,
    getTripDetails,
    editTrip,
    cancelTrip,
    listMyTrips,
    listPublicFeed
} from "../services/trip.service.js";
import { z } from "zod";
import { requestToJoin, leaveTrip } from "../services/request.service.js";

const router = Router();
router.use(protect);

const joinLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 1000 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many join requests. Please wait." }
});

router.get("/search", async (req, res, next) => {
    try {
        const query = searchTripsSchema.parse(req.query);
        const result = await searchTrips(req.user, query);
        res.json({ success: true, data: result });
    } catch (error) {
        next(error);
    }
});

router.get("/mine", async (req, res, next) => {
    try {
        const trips = await listMyTrips(req.user._id);
        res.json({ success: true, data: trips });
    } catch (error) {
        next(error);
    }
});

router.get("/feed", async (req, res, next) => {
    try {
        const items = await listPublicFeed(req.user, { area: req.query.area || "" });
        res.json({ success: true, data: items });
    } catch (error) {
        next(error);
    }
});

router.post("/", async (req, res, next) => {
    try {
        await assertWithinPlanLimit(req.tenant, "trips");
        const data = createTripSchema.parse(req.body);
        const trip = await createTrip(req.user, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Trip created",
            data: trip
        });
    } catch (error) {
        next(error);
    }
});

router.post("/multi-date", async (req, res, next) => {
    try {
        const data = multiDateTripSchema.parse(req.body);
        const trips = await createMultiDateTrips(req.user, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: `${trips.length} trips published`,
            data: trips
        });
    } catch (error) {
        next(error);
    }
});

const returnRideSchema = z.object({
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date()
}).refine(d => d.startsAt > new Date() && d.endsAt > d.startsAt, {
    message: "Return ride times must be valid and in the future"
});

router.post("/:tripId/return-ride", async (req, res, next) => {
    try {
        const times = returnRideSchema.parse(req.body);
        const trip = await createReturnTrip(req.user, req.params.tripId, times);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Return ride published",
            data: trip
        });
    } catch (error) {
        next(error);
    }
});

router.get("/:tripId", async (req, res, next) => {
    try {
        const details = await getTripDetails(req.user, req.params.tripId);
        res.json({ success: true, data: details });
    } catch (error) {
        next(error);
    }
});

router.patch("/:tripId", async (req, res, next) => {
    try {
        const data = editTripSchema.parse(req.body);
        const trip = await editTrip(req.user, req.params.tripId, data);
        res.json({ success: true, message: "Trip updated", data: trip });
    } catch (error) {
        next(error);
    }
});

router.post("/:tripId/cancel", async (req, res, next) => {
    try {
        const trip = await cancelTrip(req.user._id, req.params.tripId);
        res.json({ success: true, message: "Trip cancelled", data: trip });
    } catch (error) {
        next(error);
    }
});

router.post("/:tripId/join", joinLimiter, async (req, res, next) => {
    try {
        const { bags, customPickup, customDrop, customPickupCoords, customDropCoords, message } = joinTripSchema.parse(req.body || {});
        const joinReq = await requestToJoin(req.user, req.params.tripId, bags, {
            customPickup,
            customDrop,
            customPickupCoords,
            customDropCoords,
            message
        });
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Join request sent",
            data: joinReq
        });
    } catch (error) {
        next(error);
    }
});

router.post("/:tripId/leave", async (req, res, next) => {
    try {
        const result = await leaveTrip(req.user._id, req.params.tripId);
        res.json({
            success: true,
            message: "Left trip successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
});

export default router;
