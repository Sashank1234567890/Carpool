import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";
import geoPointSchema from "./GeoPoint.js";

const bookingSchema = new mongoose.Schema({
    cabId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Cab",
        required: true
    },
    driverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    riderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        default: null
    },
    pickup: {
        type: geoPointSchema,
        required: true
    },
    drop: {
        type: geoPointSchema,
        required: true
    },
    startsAt: {
        type: Date,
        required: true
    },
    endsAt: {
        type: Date,
        required: true
    },
    isShareable: {
        type: Boolean,
        default: false
    },
    studentsOnly: {
        type: Boolean,
        default: false
    },
    seatsRequested: {
        type: Number,
        default: 1,
        min: 1
    },
    luggageRequested: {
        type: Number,
        default: 0,
        min: 0
    },
    estimatedFare: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isInteger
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
    cancellationReason: {
        type: String,
        default: null
    }
}, { timestamps: true });

bookingSchema.index({ driverId: 1, status: 1, startsAt: 1, endsAt: 1 });
bookingSchema.index({ riderId: 1, status: 1 });
bookingSchema.index({ cabId: 1, status: 1 });

bookingSchema.plugin(tenantPlugin);

export default mongoose.model("Booking", bookingSchema);
