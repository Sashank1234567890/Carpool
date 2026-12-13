import { Router } from "express";
import { z } from "zod";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import Invoice from "../models/Invoice.js";
import Tenant from "../models/Tenant.js";
import {
    listBillingPlans,
    createCheckoutSession,
    verifyRazorpayWebhookSignature,
    processRazorpayWebhook
} from "../services/billing.service.js";

const router = Router();

router.get("/plans", (req, res) => {
    res.json({ success: true, data: listBillingPlans() });
});

router.post("/checkout", protect, requireAdmin, async (req, res, next) => {
    try {
        const { plan } = z.object({ plan: z.enum(["PRO", "ENTERPRISE"]) }).parse(req.body);
        const session = await createCheckoutSession(req.tenant, plan, req.user._id);
        res.status(StatusCodes.OK).json({ success: true, data: session });
    } catch (error) {
        next(error);
    }
});

router.post("/webhook", async (req, res, next) => {
    try {
        const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "cabpool_test_webhook_secret";
        const signature = req.headers["x-razorpay-signature"];
        const rawBody = req.rawBody || JSON.stringify(req.body);

        if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
            return res.status(StatusCodes.UNAUTHORIZED).json({
                success: false,
                message: "Invalid Razorpay webhook signature"
            });
        }

        const eventId = req.body.eventId || req.headers["x-razorpay-event-id"];
        const eventType = req.body.event || req.body.eventType;
        if (!eventId || !eventType) {
            return res.status(StatusCodes.BAD_REQUEST).json({
                success: false,
                message: "Missing eventId or event type"
            });
        }

        const result = await processRazorpayWebhook({
            eventId,
            eventType,
            payload: req.body.payload || {},
            rawBody
        });

        res.json({ success: true, data: result });
    } catch (error) {
        next(error);
    }
});

router.post("/cancel", protect, requireAdmin, async (req, res, next) => {
    try {
        const tenant = await Tenant.findById(req.tenant._id);
        tenant.billing.subscriptionStatus = "cancelled";
        tenant.plan = "FREE";
        await tenant.save();
        res.json({ success: true, message: "Subscription cancelled. Reverted to Free plan.", data: { plan: tenant.plan } });
    } catch (error) {
        next(error);
    }
});

router.get("/invoices", protect, requireAdmin, async (req, res, next) => {
    try {
        const invoices = await Invoice.find({}).sort({ createdAt: -1 }).limit(50).lean();
        res.json({ success: true, data: invoices });
    } catch (error) {
        next(error);
    }
});

export default router;
