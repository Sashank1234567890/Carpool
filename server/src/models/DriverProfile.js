import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const driverProfileSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },
    licenseNumber: {
        type: String,
        required: true,
        uppercase: true,
        trim: true
    },
    licenseDocumentKey: {
        type: String,
        required: true
    },
    licenseExpiryDate: {
        type: Date,
        required: true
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
    activeBookingWindows: [{
        bookingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Booking",
            required: true
        },
        startsAt: {
            type: Date,
            required: true
        },
        endsAt: {
            type: Date,
            required: true
        }
    }]
}, { timestamps: true });

driverProfileSchema.index({ licenseNumber: 1 }, { unique: true });

driverProfileSchema.plugin(tenantPlugin);

export default mongoose.model("DriverProfile", driverProfileSchema);
