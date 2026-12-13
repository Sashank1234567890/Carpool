import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const reportSchema = new mongoose.Schema({
    reporterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    reportedUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        default: null
    },
    bookingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Booking",
        default: null
    },
    category: {
        type: String,
        enum: [
            "HARASSMENT",
            "FAKE_PROFILE",
            "UNSAFE_DRIVING",
            "PAYMENT_DISPUTE",
            "INAPPROPRIATE_BEHAVIOUR",
            "OTHER"
        ],
        required: true
    },
    description: {
        type: String,
        required: true,
        maxlength: 2000
    },
    evidenceKeys: [{
        type: String
    }],
    status: {
        type: String,
        enum: ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"],
        default: "OPEN"
    },
    adminNotes: {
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
    }
}, { timestamps: true });

reportSchema.index({ status: 1, createdAt: -1 });

reportSchema.plugin(tenantPlugin);

export default mongoose.model("Report", reportSchema);
