import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema({
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        required: true
    },
    bookingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Booking",
        required: true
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
        maxlength: 1000,
        default: ""
    }
}, { timestamps: true });

reviewSchema.index(
    { bookingId: 1, reviewerId: 1 },
    { unique: true }
);

reviewSchema.index({ reviewedUserId: 1, createdAt: -1 });

export default mongoose.model("Review", reviewSchema);
