import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const announcementSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    body: {
        type: String,
        required: true,
        trim: true,
        maxlength: 1000
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    pinned: {
        type: Boolean,
        default: false
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

announcementSchema.plugin(tenantPlugin);

const Announcement = mongoose.model("Announcement", announcementSchema);

export default Announcement;
