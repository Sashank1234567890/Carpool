import crypto from "node:crypto";
import Tenant from "../models/Tenant.js";
import Invoice from "../models/Invoice.js";
import WebhookEvent from "../models/WebhookEvent.js";
import AuditLog from "../models/AuditLog.js";
import { getPlanConfig, PLAN_TIERS } from "../config/plans.js";
import { runWithTenant } from "../context/tenantContext.js";

export function listBillingPlans() {
    return Object.values(PLAN_TIERS);
}

export async function createCheckoutSession(tenant, planId, actorId) {
    const plan = getPlanConfig(planId);
    if (!plan || plan.id === "FREE") {
        const err = new Error("Select PRO or ENTERPRISE plan to start checkout");
        err.statusCode = 400;
        throw err;
    }

    const keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_cabpool_demo";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    const orderId = `order_test_${crypto.randomBytes(8).toString("hex")}`;

    // If real Razorpay test keys are configured, create a live test-mode order via Razorpay REST API
    if (keyId.startsWith("rzp_test_") && keySecret && !keyId.includes("demo")) {
        try {
            const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
            const resp = await fetch("https://api.razorpay.com/v1/orders", {
                method: "POST",
                headers: {
                    Authorization: `Basic ${auth}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    amount: plan.priceInr * 100,
                    currency: "INR",
                    receipt: `sub_${tenant.slug}_${Date.now()}`,
                    notes: {
                        tenantId: tenant._id.toString(),
                        plan: plan.id
                    }
                })
            });
            if (resp.ok) {
                const liveOrder = await resp.json();
                await AuditLog.create({
                    tenantId: tenant._id,
                    adminId: actorId,
                    action: "BILLING_CHECKOUT_CREATED",
                    targetType: "TENANT",
                    targetId: tenant._id,
                    metadata: { plan: plan.id, orderId: liveOrder.id }
                });
                return {
                    mode: "razorpay_test",
                    keyId,
                    orderId: liveOrder.id,
                    amountPaise: liveOrder.amount,
                    currency: "INR",
                    plan
                };
            }
        } catch {
            // Fall through to deterministic test-mode checkout payload
        }
    }

    await AuditLog.create({
        tenantId: tenant._id,
        adminId: actorId,
        action: "BILLING_CHECKOUT_CREATED",
        targetType: "TENANT",
        targetId: tenant._id,
        metadata: { plan: plan.id, orderId, simulated: true }
    });

    return {
        mode: "razorpay_test_simulator",
        keyId,
        orderId,
        amountPaise: plan.priceInr * 100,
        currency: "INR",
        plan
    };
}

export function verifyRazorpayWebhookSignature(rawBodyString, signature, secret) {
    if (!secret || !signature) return false;
    const expected = crypto
        .createHmac("sha256", secret)
        .update(rawBodyString)
        .digest("hex");

    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(String(signature), "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

export async function processRazorpayWebhook({ eventId, eventType, payload, rawBody }) {
    const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");

    // Idempotency guard via unique index on eventId
    try {
        await WebhookEvent.create({
            eventId,
            eventType,
            tenantId: payload?.notes?.tenantId || null,
            payloadHash
        });
    } catch (err) {
        if (err.code === 11000) {
            return { replay: true, eventId };
        }
        throw err;
    }

    const tenantId = payload?.notes?.tenantId;
    if (!tenantId) {
        return { replay: false, ignored: true };
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
        return { replay: false, ignored: true };
    }

    return runWithTenant({ tenantId: tenant._id }, async () => {
        if (eventType === "payment.captured" || eventType === "subscription.activated") {
            const targetPlan = payload?.notes?.plan && PLAN_TIERS[payload.notes.plan] ? payload.notes.plan : "PRO";
            const planCfg = getPlanConfig(targetPlan);
            const paymentId = payload?.paymentId || `pay_${crypto.randomBytes(6).toString("hex")}`;

            tenant.plan = targetPlan;
            tenant.status = "active";
            tenant.billing.subscriptionStatus = "active";
            tenant.billing.gracePeriodEndsAt = null;
            tenant.billing.currentPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            if (payload?.subscriptionId) {
                tenant.billing.razorpaySubscriptionId = payload.subscriptionId;
            }
            await tenant.save();

            await Invoice.create({
                tenantId: tenant._id,
                razorpayPaymentId: paymentId,
                razorpaySubscriptionId: payload?.subscriptionId || null,
                plan: targetPlan,
                amountInr: planCfg.priceInr,
                status: "PAID",
                paidAt: new Date()
            });
        } else if (eventType === "payment.failed") {
            tenant.billing.subscriptionStatus = "past_due";
            tenant.billing.gracePeriodEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
            await tenant.save();
        } else if (eventType === "subscription.cancelled") {
            tenant.billing.subscriptionStatus = "cancelled";
            tenant.plan = "FREE";
            await tenant.save();
        }

        return { replay: false, processed: true, plan: tenant.plan, status: tenant.status };
    });
}
