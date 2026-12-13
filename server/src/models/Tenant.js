import mongoose from "mongoose";

const tenantSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        match: /^[a-z0-9-]+$/
    },
    logoUrl: {
        type: String,
        default: null
    },
    brandColor: {
        primary: { type: String, default: "#4F46E5" },
        primaryHover: { type: String, default: "#4338CA" },
        primarySoft: { type: String, default: "#EEF2FF" }
    },
    verifiedEmailDomains: [{
        type: String,
        lowercase: true,
        trim: true
    }],
    status: {
        type: String,
        enum: ["trial", "active", "suspended", "pending_deletion"],
        default: "trial"
    },
    trialEndsAt: {
        type: Date,
        default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    },
    plan: {
        type: String,
        enum: ["FREE", "PRO", "ENTERPRISE"],
        default: "FREE"
    },
    billing: {
        razorpayCustomerId: { type: String, default: null },
        razorpaySubscriptionId: { type: String, default: null },
        subscriptionStatus: {
            type: String,
            enum: ["none", "trialing", "active", "past_due", "cancelled"],
            default: "trialing"
        },
        currentPeriodEnd: { type: Date, default: null },
        gracePeriodEndsAt: { type: Date, default: null }
    },
    settings: {
        allowedRideTypes: {
            type: [String],
            default: ["SHARED", "PRIVATE"]
        },
        campusMode: { type: Boolean, default: false },
        groupsEnabled: { type: Boolean, default: true },
        maxDailyRidesPerDriver: { type: Number, default: 4, min: 1, max: 20 },
        minMinutesBetweenRides: { type: Number, default: 60, min: 15, max: 480 }
    },
    deletionRequestedAt: { type: Date, default: null },
    deletionScheduledAt: { type: Date, default: null },
    isPublicDefault: { type: Boolean, default: false }
}, { timestamps: true });

const Tenant = mongoose.model("Tenant", tenantSchema);

export default Tenant;
