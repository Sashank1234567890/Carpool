import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const groupSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 80
    },
    kind: {
        type: String,
        enum: ["HOSTEL", "BATCH", "CLUB", "DEPARTMENT", "SOCIETY"],
        default: "CLUB"
    },
    description: {
        type: String,
        trim: true,
        maxlength: 300,
        default: ""
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    memberIds: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }]
}, { timestamps: true });

groupSchema.plugin(tenantPlugin);
groupSchema.index({ tenantId: 1, name: 1 }, { unique: true });

const Group = mongoose.model("Group", groupSchema);

export default Group;
