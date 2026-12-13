import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const joinRequestSchema = new mongoose.Schema({
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        required: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    bags: {
        type: Number,
        default: 0,
        min: 0
    },
    customPickup: {
        type: String,
        trim: true,
        maxlength: 150,
        default: ""
    },
    message: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },
    status: {
        type: String,
        enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"],
        default: "PENDING"
    }
}, { timestamps: true });

joinRequestSchema.index({ tripId: 1, userId: 1 }, { unique: true });
joinRequestSchema.index({ userId: 1, status: 1 });

joinRequestSchema.plugin(tenantPlugin);

export default mongoose.model("JoinRequest", joinRequestSchema);
