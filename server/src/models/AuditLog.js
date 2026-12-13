import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const auditLogSchema = new mongoose.Schema({
    adminId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    action: {
        type: String,
        required: true
    },
    targetType: {
        type: String,
        enum: [
            "USER",
            "DRIVER",
            "CAB",
            "TRIP",
            "BOOKING",
            "REPORT",
            "STUDENT",
            "TENANT",
            "BILLING"
        ],
        required: true
    },
    targetId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    reason: {
        type: String,
        default: null,
        maxlength: 1000
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    }
}, { timestamps: true });

auditLogSchema.index({ adminId: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });

auditLogSchema.plugin(tenantPlugin);

export default mongoose.model("AuditLog", auditLogSchema);
