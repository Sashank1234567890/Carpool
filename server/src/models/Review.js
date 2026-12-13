import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const reviewSchema = new mongoose.Schema({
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
    reviewerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    reviewedUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },
    comment: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ""
    }
}, { timestamps: true });

reviewSchema.index(
    { reviewerId: 1, reviewedUserId: 1, tripId: 1, bookingId: 1 },
    { unique: true }
);

reviewSchema.index({ reviewedUserId: 1, createdAt: -1 });

reviewSchema.plugin(tenantPlugin);

export default mongoose.model("Review", reviewSchema);
