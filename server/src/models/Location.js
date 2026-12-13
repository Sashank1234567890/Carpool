import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const locationSchema = new mongoose.Schema({
    tripId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip",
        required: true
    },
    driverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    location: {
        type: {
            type: String,
            enum: ["Point"],
            default: "Point",
            required: true
        },
        coordinates: {
            type: [Number],
            required: true
        }
    },
    recordedAt: {
        type: Date,
        default: Date.now
    },
    expiresAt: {
        type: Date,
        required: true
    }
}, { timestamps: true });

locationSchema.index({ location: "2dsphere" });
locationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
locationSchema.index({ tripId: 1, recordedAt: -1 });

locationSchema.plugin(tenantPlugin);

export default mongoose.model("Location", locationSchema);
