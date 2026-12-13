import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const notificationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    title: {
        type: String,
        required: true,
        maxlength: 100
    },
    message: {
        type: String,
        required: true,
        maxlength: 500
    },
    type: {
        type: String,
        enum: [
            "BOOKING",
            "TRIP",
            "VERIFICATION",
            "MESSAGE",
            "SAFETY",
            "SYSTEM"
        ],
        required: true
    },
    referenceId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null
    },
    isRead: {
        type: Boolean,
        default: false
    }
}, { timestamps: true });

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

notificationSchema.plugin(tenantPlugin);

export default mongoose.model("Notification", notificationSchema);
