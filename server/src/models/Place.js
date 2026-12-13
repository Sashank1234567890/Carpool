import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const placeSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    category: {
        type: String,
        enum: ["GATE", "HOSTEL", "LIBRARY", "METRO", "STATION", "AIRPORT", "OFFICE", "OTHER"],
        default: "OTHER"
    },
    coordinates: {
        type: [Number],
        default: [77.1926, 28.5450] // [lng, lat]
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

placeSchema.plugin(tenantPlugin);
placeSchema.index({ tenantId: 1, name: 1 }, { unique: true });

const Place = mongoose.model("Place", placeSchema);

export default Place;
