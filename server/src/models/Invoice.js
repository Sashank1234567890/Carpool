import mongoose from "mongoose";
import { tenantPlugin } from "../plugins/tenant.plugin.js";

const invoiceSchema = new mongoose.Schema({
    razorpayPaymentId: {
        type: String,
        required: true
    },
    razorpaySubscriptionId: {
        type: String,
        default: null
    },
    plan: {
        type: String,
        enum: ["FREE", "PRO", "ENTERPRISE"],
        required: true
    },
    amountInr: {
        type: Number,
        required: true,
        min: 0
    },
    status: {
        type: String,
        enum: ["PAID", "FAILED", "REFUNDED"],
        default: "PAID"
    },
    paidAt: {
        type: Date,
        default: Date.now
    }
}, { timestamps: true });

invoiceSchema.plugin(tenantPlugin);
invoiceSchema.index({ tenantId: 1, razorpayPaymentId: 1 }, { unique: true });

const Invoice = mongoose.model("Invoice", invoiceSchema);

export default Invoice;
