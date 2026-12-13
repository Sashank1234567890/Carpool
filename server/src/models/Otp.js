import mongoose from "mongoose";

const otpSchema = new mongoose.Schema({
    target: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
    },
    purpose: {
        type: String,
        enum: [
            "EMAIL_VERIFICATION",
            "COLLEGE_EMAIL_VERIFICATION",
            "PHONE_VERIFICATION",
            "PASSWORD_RESET"
        ],
        required: true
    },
    otpHash: {
        type: String,
        required: true,
        select: false
    },
    attempts: {
        type: Number,
        default: 0
    },
    expiresAt: {
        type: Date,
        required: true
    }
}, { timestamps: true });

otpSchema.index({ target: 1, purpose: 1 }, { unique: true });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Otp", otpSchema);
