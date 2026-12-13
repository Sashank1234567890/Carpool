import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 80
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    passwordHash: {
        type: String,
        required: true,
        select: false
    },
    phone: {
        type: String,
        default: null,
        select: false
    },
    age: {
        type: Number,
        min: 18,
        max: 100,
        default: null
    },
    gender: {
        type: String,
        enum: ["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"],
        default: "PREFER_NOT_TO_SAY"
    },
    roles: {
        type: [{
            type: String,
            enum: ["RIDER", "DRIVER", "ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"]
        }],
        default: ["RIDER"]
    },
    privacy: {
        showAge: {
            type: Boolean,
            default: true
        },
        showGender: {
            type: Boolean,
            default: true
        }
    },
    profilePhoto: {
        type: String,
        default: null
    },
    photoStatus: {
        type: String,
        enum: ["NONE", "PENDING", "APPROVED", "REJECTED", "RESUBMISSION_REQUIRED"],
        default: "NONE"
    },
    photoRejectionReason: {
        type: String,
        default: null
    },
    photoVerifiedAt: {
        type: Date,
        default: null
    },
    isEmailVerified: {
        type: Boolean,
        default: false
    },
    isVerifiedStudent: {
        type: Boolean,
        default: false
    },
    studentDomain: {
        type: String,
        default: null
    },
    acceptedTripWindows: [{
        tripId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Trip",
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
    }],
    isPhoneVerified: {
        type: Boolean,
        default: false
    },
    suspendedAt: {
        type: Date,
        default: null
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    ratingAverage: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    ratingCount: {
        type: Number,
        default: 0,
        min: 0
    }
}, { timestamps: true });

userSchema.plugin(tenantPlugin);

export default mongoose.model("User", userSchema);
