import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const studentVerificationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },
    collegeName: {
        type: String,
        required: true,
        trim: true
    },
    collegeEmail: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
    },
    collegeDomain: {
        type: String,
        required: true,
        lowercase: true
    },
    documentKey: {
        type: String,
        default: null
    },
    status: {
        type: String,
        enum: ["PENDING", "VERIFIED", "REJECTED"],
        default: "PENDING"
    },
    rejectionReason: {
        type: String,
        default: null
    },
    verifiedAt: {
        type: Date,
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

studentVerificationSchema.plugin(tenantPlugin);

export default mongoose.model("StudentVerification", studentVerificationSchema);
