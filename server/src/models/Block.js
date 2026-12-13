import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const blockSchema = new mongoose.Schema({
    blockerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    blockedUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    reason: {
        type: String,
        maxlength: 300,
        default: null
    }
}, { timestamps: true });

blockSchema.index(
    { blockerId: 1, blockedUserId: 1 },
    { unique: true }
);

blockSchema.plugin(tenantPlugin);

export default mongoose.model("Block", blockSchema);
