import mongoose from "mongoose";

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
    }
}, { timestamps: true });

cabSchema.index({ driverId: 1 });

export default mongoose.model("Cab", cabSchema);
