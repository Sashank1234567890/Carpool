import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import app from "../src/app.js";
import Tenant from "../src/models/Tenant.js";
import User from "../src/models/User.js";
import Trip from "../src/models/Trip.js";
import Invoice from "../src/models/Invoice.js";
import Place from "../src/models/Place.js";
import Announcement from "../src/models/Announcement.js";
import { migrateExistingDocsToPublicTenant } from "../src/scripts/migrateToPublicTenant.js";
import { setupTestDb, teardownTestDb, clearTestDb } from "./helpers/testDb.js";

describe("Phase E Part 2: Multi-Tenant SaaS Isolation, Plans, Billing & Migration", () => {
    beforeAll(async () => {
        await setupTestDb();
    });

    afterAll(async () => {
        await teardownTestDb();
    });

    beforeEach(async () => {
        await clearTestDb();
    });

    async function onboardAndLogin(slug, adminEmail, places = []) {
        const res = await request(app).post("/api/tenants/onboard").send({
            name: `${slug.toUpperCase()} Org`,
            slug,
            adminName: `${slug} Admin`,
            adminEmail,
            adminPassword: "Password123!",
            verifiedEmailDomains: [`${slug}.edu.in`],
            primaryColor: "#4F46E5",
            places
        });
        expect(res.status).toBe(201);

        const loginRes = await request(app)
            .post("/api/auth/login")
            .set("x-tenant-slug", slug)
            .send({ email: adminEmail, password: "Password123!" });
        expect(loginRes.status).toBe(200);

        const cookies = loginRes.headers["set-cookie"] || [];
        const csrfCookie = cookies.find((c) => c.startsWith("cabpool_csrf="));
        const csrfToken = csrfCookie ? csrfCookie.split(";")[0].split("=")[1] : "";

        return { cookies, csrfToken, tenant: res.body.data.tenant };
    }

    it("enforces strict cross-tenant isolation across places, announcements, trips, and headers", async () => {
        const alpha = await onboardAndLogin("alpha-univ", "admin@alpha.edu.in", [
            { name: "Alpha Main Gate", category: "GATE" }
        ]);
        const beta = await onboardAndLogin("beta-corp", "admin@beta.edu.in", [
            { name: "Beta Tower A", category: "OFFICE" }
        ]);

        // Alpha creates an announcement
        const annRes = await request(app)
            .post("/api/tenant-admin/announcements")
            .set("Cookie", alpha.cookies)
            .set("x-csrf-token", alpha.csrfToken)
            .set("x-tenant-slug", "alpha-univ")
            .send({ title: "Alpha Shuttle Notice", body: "Gate 1 closed until 6 PM" });
        expect(annRes.status).toBe(201);

        // Beta queries its own places & announcements — must NOT see Alpha's data
        const betaPlaces = await request(app)
            .get("/api/tenant-admin/places")
            .set("Cookie", beta.cookies)
            .set("x-tenant-slug", "beta-corp");
        expect(betaPlaces.status).toBe(200);
        expect(betaPlaces.body.data.map((p) => p.name)).toEqual(["Beta Tower A"]);

        const betaAnns = await request(app)
            .get("/api/tenant-admin/announcements")
            .set("Cookie", beta.cookies)
            .set("x-tenant-slug", "beta-corp");
        expect(betaAnns.status).toBe(200);
        expect(betaAnns.body.data).toHaveLength(0);

        // Beta admin trying to spoof x-tenant-slug: alpha-univ is blocked with 403
        const spoofRes = await request(app)
            .get("/api/tenant-admin/members")
            .set("Cookie", beta.cookies)
            .set("x-tenant-slug", "alpha-univ");
        expect(spoofRes.status).toBe(403);
    });

    it("blocks actions at exact FREE plan limit and unlocks after Razorpay webhook upgrade with idempotency", async () => {
        const org = await onboardAndLogin("nit-limit", "admin@nitlimit.edu.in");

        // FREE plan allows maxAnnouncements = 5
        for (let i = 1; i <= 5; i++) {
            const r = await request(app)
                .post("/api/tenant-admin/announcements")
                .set("Cookie", org.cookies)
                .set("x-csrf-token", org.csrfToken)
                .set("x-tenant-slug", "nit-limit")
                .send({ title: `Notice ${i}`, body: `Details ${i}` });
            expect(r.status).toBe(201);
        }

        // 6th announcement must fail at the limit
        const blocked = await request(app)
            .post("/api/tenant-admin/announcements")
            .set("Cookie", org.cookies)
            .set("x-csrf-token", org.csrfToken)
            .set("x-tenant-slug", "nit-limit")
            .send({ title: "Notice 6", body: "Should fail" });
        expect(blocked.status).toBe(403);
        expect(blocked.body.code).toBe("PLAN_LIMIT_REACHED");

        // Prepare Razorpay webhook payload
        const webhookPayload = {
            eventId: "evt_test_upgrade_001",
            event: "payment.captured",
            payload: {
                paymentId: "pay_test_001",
                notes: {
                    tenantId: org.tenant.id,
                    plan: "PRO"
                }
            }
        };
        const rawBody = JSON.stringify(webhookPayload);
        const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "cabpool_test_webhook_secret";

        // Bad signature must be rejected
        const badSigRes = await request(app)
            .post("/api/billing/webhook")
            .set("x-razorpay-signature", "invalid_signature_hex")
            .send(webhookPayload);
        expect(badSigRes.status).toBe(401);

        // Valid signature upgrades tenant to PRO & creates 1 invoice
        const validSig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
        const okWebhook = await request(app)
            .post("/api/billing/webhook")
            .set("x-razorpay-signature", validSig)
            .set("Content-Type", "application/json")
            .send(rawBody);
        expect(okWebhook.status).toBe(200);
        expect(okWebhook.body.data.plan).toBe("PRO");
        expect(okWebhook.body.data.replay).toBe(false);

        // Replay of exact same eventId is a safe no-op and does not duplicate Invoice
        const replayWebhook = await request(app)
            .post("/api/billing/webhook")
            .set("x-razorpay-signature", validSig)
            .set("Content-Type", "application/json")
            .send(rawBody);
        expect(replayWebhook.status).toBe(200);
        expect(replayWebhook.body.data.replay).toBe(true);

        const invoices = await Invoice.find({ tenantId: org.tenant.id }).setOptions({ skipTenantFilter: true });
        expect(invoices).toHaveLength(1);

        // Now 6th announcement succeeds on PRO plan!
        const unlocked = await request(app)
            .post("/api/tenant-admin/announcements")
            .set("Cookie", org.cookies)
            .set("x-csrf-token", org.csrfToken)
            .set("x-tenant-slug", "nit-limit")
            .send({ title: "Notice 6", body: "Unlocked on Pro" });
        expect(unlocked.status).toBe(201);
    });

    it("migrates legacy documents without tenantId into the default Public tenant without loss", async () => {
        const passwordHash = await bcrypt.hash("Pass1234!", 10);
        const legacyUser = await User.create({
            name: "Legacy Rider",
            email: "legacy@example.com",
            passwordHash,
            age: 22,
            isEmailVerified: true,
            tenantId: null
        });

        const now = Date.now();
        await Trip.create({
            ownerId: legacyUser._id,
            pickup: {
                name: "Hauz Khas",
                location: { type: "Point", coordinates: [77.2066, 28.5494] }
            },
            destination: {
                name: "IGI Airport",
                location: { type: "Point", coordinates: [77.0999, 28.5562] }
            },
            startsAt: new Date(now + 3600_000),
            endsAt: new Date(now + 7200_000),
            totalSeats: 4,
            maxBookableSeats: 3,
            availableSeats: 3,
            luggageCapacity: 4,
            availableLuggage: 3,
            estimatedFare: 600,
            memberIds: [legacyUser._id],
            tenantId: null
        });

        const result = await migrateExistingDocsToPublicTenant();
        expect(result.updated.User).toBeGreaterThanOrEqual(1);
        expect(result.updated.Trip).toBeGreaterThanOrEqual(1);

        const pub = await Tenant.findOne({ slug: "public" });
        expect(pub).toBeTruthy();

        const migratedUser = await User.findById(legacyUser._id).setOptions({ skipTenantFilter: true });
        expect(migratedUser.tenantId.toString()).toBe(pub._id.toString());
    });
});
