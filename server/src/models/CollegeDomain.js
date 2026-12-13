import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const collegeDomainSchema = new mongoose.Schema({
    domain: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    collegeName: {
        type: String,
        required: true,
        trim: true
    },
    country: {
        type: String,
        default: "IN"
    },
    isActive: {
        type: Boolean,
        default: true
    },
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    }
}, { timestamps: true });

collegeDomainSchema.plugin(tenantPlugin);

export default mongoose.model("CollegeDomain", collegeDomainSchema);
