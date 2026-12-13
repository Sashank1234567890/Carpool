import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";

export async function createJsonBackup(outputDir) {
    await fs.mkdir(outputDir, { recursive: true });
    const [tenants, users, trips, bookings] = await Promise.all([
        Tenant.find({}).lean(),
        User.find({}).setOptions({ skipTenantFilter: true }).lean(),
        Trip.find({}).setOptions({ skipTenantFilter: true }).lean(),
        Booking.find({}).setOptions({ skipTenantFilter: true }).lean()
    ]);

    const snapshot = {
        createdAt: new Date().toISOString(),
        counts: {
            tenants: tenants.length,
            users: users.length,
            trips: trips.length,
            bookings: bookings.length
        },
        collections: { tenants, users, trips, bookings }
    };

    const filePath = path.join(outputDir, `cabpool-backup-${Date.now()}.json`);
    await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), "utf8");
    return { filePath, counts: snapshot.counts };
}

export async function verifyBackupFile(filePath) {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed?.collections?.tenants || !parsed?.collections?.users) {
        throw new Error("Invalid backup archive structure");
    }
    return {
        valid: true,
        createdAt: parsed.createdAt,
        counts: parsed.counts
    };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    (async () => {
        await mongoose.connect(process.env.MONGO_URI);
        const dir = path.resolve(process.cwd(), "backups");
        const { filePath, counts } = await createJsonBackup(dir);
        const verification = await verifyBackupFile(filePath);
        console.log("Backup created & verified:", { filePath, counts, verification });
        await mongoose.disconnect();
    })().catch((err) => {
        console.error("Backup failed:", err);
        process.exit(1);
    });
}
