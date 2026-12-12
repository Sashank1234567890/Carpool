import mongoose from "mongoose";
import geoPointSchema from "./GeoPoint.js";

const bookingSchema = new mongoose.Schema({
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        required: true
    },
    passengerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    seatsBooked: {
        type: Number,
        required: true,
        min: 1
    },
    luggageBooked: {
        type: Number,
        default: 0,
        min: 0
    },
    pickup: {
        type: geoPointSchema,
        required: true
    },
    drop: {
        type: geoPointSchema,
        required: true
    },
    estimatedFare: {
        type: Number,
        required: true,
        min: 0
    },
    status: {
        type: String,
        enum: [
            "REQUESTED",
            "ACCEPTED",
            "ARRIVING",
            "ONGOING",
            "COMPLETED",
            "CANCELLED",
            "REJECTED"
        ],
        default: "REQUESTED"
    },
    shareableWithCollege: {
        type: Boolean,
        default: false
    },
    cancellationReason: {
        type: String,
        default: null
    }
}, { timestamps: true });

bookingSchema.index({ tripId: 1, passengerId: 1 }, { unique: true });
bookingSchema.index({ passengerId: 1, status: 1 });
bookingSchema.index({ tripId: 1, status: 1 });

export default mongoose.model("Booking", bookingSchema);
