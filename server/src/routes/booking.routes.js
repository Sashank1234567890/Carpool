import { Router } from "express";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import { createBookingSchema, updateBookingStatusSchema, shareBookingSchema } from "../validators/booking.validator.js";
import {
    createBooking,
    updateBookingStatus,
    shareAcceptedBooking,
    listMyBookings,
    getExactBookingLocation
} from "../services/booking.service.js";

const router = Router();
router.use(protect);

router.get("/mine", async (req, res, next) => {
    try {
        const bookings = await listMyBookings(req.user._id);
        res.json({ success: true, data: bookings });
    } catch (error) {
        next(error);
    }
});

router.post("/", async (req, res, next) => {
    try {
        const data = createBookingSchema.parse(req.body);
        const booking = await createBooking(req.user, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Booking requested",
            data: booking
        });
    } catch (error) {
        next(error);
    }
});

router.patch("/:bookingId/status", async (req, res, next) => {
    try {
        const { status, cancellationReason } = updateBookingStatusSchema.parse(req.body);
        const booking = await updateBookingStatus(
            req.user._id,
            req.params.bookingId,
            status,
            cancellationReason
        );
        res.json({
            success: true,
            message: `Booking updated to ${status}`,
            data: booking
        });
    } catch (error) {
        next(error);
    }
});

router.post("/:bookingId/share", async (req, res, next) => {
    try {
        const data = shareBookingSchema.parse(req.body || {});
        const result = await shareAcceptedBooking(req.user, req.params.bookingId, data);
        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Booking shared as a trip",
            data: result
        });
    } catch (error) {
        next(error);
    }
});

router.get("/:bookingId/location", async (req, res, next) => {
    try {
        const data = await getExactBookingLocation(req.user, req.params.bookingId);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
});

export default router;
