import "dotenv/config";
import mongoose from "mongoose";
import { ensurePublicTenant } from "../services/tenant.service.js";
import User from "../models/User.js";
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import Booking from "../models/Booking.js";
import Trip from "../models/Trip.js";
import JoinRequest from "../models/JoinRequest.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import Block from "../models/Block.js";
import Report from "../models/Report.js";
import Review from "../models/Review.js";
import AuditLog from "../models/AuditLog.js";
import StudentVerification from "../models/StudentVerification.js";
import Location from "../models/Location.js";

const TENANT_MODELS = [
    ["User", User],
    ["DriverProfile", DriverProfile],
    ["Cab", Cab],
    ["Booking", Booking],
    ["Trip", Trip],
    ["JoinRequest", JoinRequest],
    ["Message", Message],
    ["Notification", Notification],
    ["Block", Block],
    ["Report", Report],
    ["Review", Review],
    ["AuditLog", AuditLog],
    ["StudentVerification", StudentVerification],
    ["Location", Location]
];

export async function migrateExistingDocsToPublicTenant() {
    const publicTenant = await ensurePublicTenant();
    const summary = { tenantId: publicTenant._id.toString(), updated: {} };

    for (const [name, Model] of TENANT_MODELS) {
        const res = await Model.updateMany(
            { $or: [{ tenantId: null }, { tenantId: { $exists: false } }] },
            { $set: { tenantId: publicTenant._id } },
            { skipTenantFilter: true }
        );
        summary.updated[name] = res.modifiedCount || 0;
    }

    return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    (async () => {
        await mongoose.connect(process.env.MONGO_URI);
        const result = await migrateExistingDocsToPublicTenant();
        console.log("Migration complete:", JSON.stringify(result, null, 2));
        await mongoose.disconnect();
    })().catch((err) => {
        console.error("Migration failed:", err);
        process.exit(1);
    });
}
