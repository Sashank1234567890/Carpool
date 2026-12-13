import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const cabSchema = new mongoose.Schema({
    driverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    vehicleNumber: {
        type: String,
        required: true,
        uppercase: true,
        trim: true,
        unique: true
    },
    vehicleModel: {
        type: String,
        required: true,
        trim: true
    },
    vehicleType: {
        type: String,
        enum: ["HATCHBACK", "SEDAN", "SUV", "OTHER"],
        required: true
    },
    color: {
        type: String,
        trim: true,
        default: ""
    },
    photos: [{
        key: { type: String, required: true },
        isPrimary: { type: Boolean, default: false },
        uploadedAt: { type: Date, default: Date.now }
    }],
    photoStatus: {
        type: String,
        enum: ["NONE", "PENDING", "APPROVED", "REJECTED", "RESUBMISSION_REQUIRED"],
        default: "NONE"
    },
    totalSeats: {
        type: Number,
        required: true,
        min: 2,
        max: 12
    },
    luggageCapacity: {
        type: Number,
        default: 0,
        min: 0
    },
    rcDocumentKey: {
        type: String,
        required: true
    },
    insuranceDocumentKey: {
        type: String,
        default: null
    },
    pucDocumentKey: {
        type: String,
        default: null
    },
    verificationStatus: {
        type: String,
        enum: [
            "PENDING",
            "APPROVED",
            "REJECTED",
            "RESUBMISSION_REQUIRED",
            "SUSPENDED"
        ],
        default: "PENDING"
    },
    rejectionReason: {
        type: String,
        default: null
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    reviewedAt: {
        type: Date,
        default: null
    },
    status: {
        type: String,
        enum: ["ACTIVE", "INACTIVE"],
        default: "ACTIVE"
    },
    fare: {
        type: Number,
        default: 0,
        min: 0,
        validate: Number.isInteger
    },
    areaName: {
        type: String,
        trim: true,
        default: "Delhi NCR"
    },
    isOnline: {
        type: Boolean,
        default: false
    },
    location: {
        type: {
            type: String,
            enum: ["Point"]
        },
        coordinates: {
            type: [Number],
            default: undefined
        }
    },
    lastLocationAt: {
        type: Date,
        default: null
    }
}, { timestamps: true });

cabSchema.index({ driverId: 1 });
cabSchema.index({ location: "2dsphere" }, { sparse: true });
cabSchema.index({ isOnline: 1, verificationStatus: 1, status: 1 });

cabSchema.plugin(tenantPlugin);

export default mongoose.model("Cab", cabSchema);
