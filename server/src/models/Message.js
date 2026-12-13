import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const messageSchema = new mongoose.Schema({
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        required: true
    },
    senderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    receiverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    message: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000
    },
    messageType: {
        type: String,
        enum: ["TEXT", "SYSTEM"],
        default: "TEXT"
    },
    isPreBookingInquiry: {
        type: Boolean,
        default: false
    },
    inquiryRiderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    readAt: {
        type: Date,
        default: null
    }
}, { timestamps: true });

messageSchema.index({ tripId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, readAt: 1 });

messageSchema.plugin(tenantPlugin);

export default mongoose.model("Message", messageSchema);
