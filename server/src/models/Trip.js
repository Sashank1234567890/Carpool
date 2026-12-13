import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";
import geoPointSchema from "./GeoPoint.js";

const tripSchema = new mongoose.Schema({
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    bookingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Booking",
        default: null
    },
    driverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    cabId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Cab",
        default: null
    },
    memberIds: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }],
    pickup: {
        type: geoPointSchema,
        required: true
    },
    destination: {
        type: geoPointSchema,
        required: true
    },
    stopovers: [{
        type: geoPointSchema
    }],
    startsAt: {
        type: Date,
        required: true
    },
    endsAt: {
        type: Date,
        default: null
    },
    totalSeats: {
        type: Number,
        required: true,
        min: 2
    },
    maxBookableSeats: {
        type: Number,
        required: true,
        min: 1
    },
    bookedSeats: {
        type: Number,
        default: 0,
        min: 0
    },
    availableSeats: {
        type: Number,
        required: true,
        min: 0
    },
    luggageCapacity: {
        type: Number,
        default: 0,
        min: 0
    },
    bookedLuggage: {
        type: Number,
        default: 0,
        min: 0
    },
    availableLuggage: {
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
    visibility: {
        type: String,
        enum: ["PUBLIC", "COLLEGE_ONLY"],
        default: "PUBLIC"
    },
    studentsOnly: {
        type: Boolean,
        default: false
    },
    pickupRules: {
        maxPickupDistance: {
            type: Number,
            default: 5,
            min: 0
        },
        maxDetourDistance: {
            type: Number,
            default: 5,
            min: 0
        },
        allowedRegions: [{
            type: String,
            trim: true
        }]
    },
    bookingMode: {
        type: String,
        enum: ["INSTANT", "APPROVAL"],
        default: "APPROVAL"
    },
    sameGenderOnly: {
        type: Boolean,
        default: false
    },
    notes: {
        type: String,
        maxlength: 500,
        default: ""
    },
    status: {
        type: String,
        enum: ["OPEN", "FULL", "CANCELLED", "COMPLETED"],
        default: "OPEN"
    }
}, { timestamps: true });

tripSchema.index({ "pickup.location": "2dsphere" });
tripSchema.index({ "destination.location": "2dsphere" });
tripSchema.index({ status: 1, visibility: 1, startsAt: 1 });
tripSchema.index({ "destination.name": 1, startsAt: 1 });
tripSchema.index({ "destination.name": "text" });

tripSchema.plugin(tenantPlugin);

export default mongoose.model("Trip", tripSchema);
