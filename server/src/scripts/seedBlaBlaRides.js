import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import Trip from "../models/Trip.js";
import { ensurePublicTenant } from "../services/tenant.service.js";
import { runWithTenant } from "../context/tenantContext.js";

const SAMPLE_RIDES = [
    {
        driverEmail: "driver.rajesh@cabpool.local",
        driverName: "Rajesh Verma",
        ratingAverage: 4.8,
        ratingCount: 42,
        vehicleNumber: "UP15 AB 4321",
        vehicleModel: "Maruti Swift Dzire",
        color: "Pearl White",
        pickup: { name: "Meerut", coordinates: [77.7064, 28.9845] },
        destination: { name: "Panipat", coordinates: [76.9635, 29.3909] },
        stopovers: [{ name: "Sonipat", coordinates: [77.0151, 28.9931] }],
        hoursFromNow: 3,
        durationHours: 3,
        totalSeats: 4,
        estimatedFare: 900,
        bookingMode: "APPROVAL",
        maxPickupDistance: 20,
        notes: "Highway route via Sonipat. Can pick up near Modipuram / NH-58."
    },
    {
        driverEmail: "driver.anita@cabpool.local",
        driverName: "Anita Kapoor",
        ratingAverage: 4.9,
        ratingCount: 68,
        vehicleNumber: "DL3C XY 8820",
        vehicleModel: "Honda City",
        color: "Silver",
        pickup: { name: "IIT Delhi", coordinates: [77.1925, 28.5450] },
        destination: { name: "IGI Airport T3", coordinates: [77.0880, 28.5562] },
        stopovers: [{ name: "Hauz Khas", coordinates: [77.2066, 28.5494] }],
        hoursFromNow: 2,
        durationHours: 1.5,
        totalSeats: 4,
        estimatedFare: 600,
        bookingMode: "INSTANT",
        maxPickupDistance: 15,
        notes: "AC on, space for 3 cabin bags. Instant confirmation."
    },
    {
        driverEmail: "driver.vikram@cabpool.local",
        driverName: "Vikram Singh",
        ratingAverage: 4.7,
        ratingCount: 29,
        vehicleNumber: "HR26 DQ 5511",
        vehicleModel: "Toyota Innova Crysta",
        color: "Metallic Grey",
        pickup: { name: "Noida Sector 62", coordinates: [77.3649, 28.6279] },
        destination: { name: "Gurgaon CyberHub", coordinates: [77.0888, 28.4950] },
        stopovers: [{ name: "Connaught Place", coordinates: [77.2167, 28.6315] }],
        hoursFromNow: 5,
        durationHours: 2,
        totalSeats: 6,
        estimatedFare: 1200,
        bookingMode: "APPROVAL",
        maxPickupDistance: 15,
        notes: "Daily office commute via DND & Ring Road."
    },
    {
        driverEmail: "driver.sanjay@cabpool.local",
        driverName: "Sanjay Rao",
        ratingAverage: 4.6,
        ratingCount: 19,
        vehicleNumber: "UP14 CD 9012",
        vehicleModel: "Hyundai Creta",
        color: "Black",
        pickup: { name: "Ghaziabad", coordinates: [77.4538, 28.6692] },
        destination: { name: "Faridabad", coordinates: [77.3178, 28.4089] },
        stopovers: [{ name: "Noida Sector 62", coordinates: [77.3649, 28.6279] }],
        hoursFromNow: 8,
        durationHours: 2,
        totalSeats: 4,
        estimatedFare: 720,
        bookingMode: "INSTANT",
        maxPickupDistance: 15,
        notes: "Smooth expressway ride."
    }
];

async function seed() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is missing in .env");
    }
    await mongoose.connect(process.env.MONGO_URI);
    const pub = await ensurePublicTenant();
    const passwordHash = await bcrypt.hash("Driver123!", 10);

    await runWithTenant({ tenantId: pub._id, isPublicDefault: true }, async () => {
        for (const item of SAMPLE_RIDES) {
            let driver = await User.findOne({ email: item.driverEmail }).setOptions({ skipTenantFilter: true });
            if (!driver) {
                driver = await User.create({
                    tenantId: pub._id,
                    name: item.driverName,
                    email: item.driverEmail,
                    passwordHash,
                    age: 32,
                    roles: ["DRIVER"],
                    isEmailVerified: true,
                    ratingAverage: item.ratingAverage,
                    ratingCount: item.ratingCount
                });
            }

            await DriverProfile.findOneAndUpdate(
                { userId: driver._id },
                {
                    $setOnInsert: {
                        tenantId: pub._id,
                        userId: driver._id,
                        licenseNumber: `DL-${item.vehicleNumber.replace(/\s+/g, "")}`,
                        licenseDocumentKey: "seeded-doc",
                        licenseExpiryDate: new Date(Date.now() + 365 * 24 * 3600_000),
                        verificationStatus: "APPROVED"
                    }
                },
                { upsert: true, returnDocument: "after" }
            );

            const cab = await Cab.findOneAndUpdate(
                { vehicleNumber: item.vehicleNumber },
                {
                    $setOnInsert: {
                        tenantId: pub._id,
                        driverId: driver._id,
                        vehicleNumber: item.vehicleNumber,
                        vehicleModel: item.vehicleModel,
                        color: item.color,
                        vehicleType: item.totalSeats >= 6 ? "SUV" : "SEDAN",
                        totalSeats: item.totalSeats,
                        luggageCapacity: 4,
                        fare: item.estimatedFare,
                        rcDocumentKey: "seeded-rc",
                        verificationStatus: "APPROVED",
                        isOnline: true
                    }
                },
                { upsert: true, returnDocument: "after" }
            );

            const startsAt = new Date(Date.now() + item.hoursFromNow * 3600_000);
            const endsAt = new Date(startsAt.getTime() + item.durationHours * 3600_000);

            const existingOpen = await Trip.findOne({
                ownerId: driver._id,
                "pickup.name": item.pickup.name,
                "destination.name": item.destination.name,
                status: "OPEN",
                startsAt: { $gt: new Date() }
            });

            if (!existingOpen) {
                await Trip.create({
                    tenantId: pub._id,
                    ownerId: driver._id,
                    driverId: driver._id,
                    cabId: cab._id,
                    memberIds: [driver._id],
                    pickup: {
                        name: item.pickup.name,
                        location: { type: "Point", coordinates: item.pickup.coordinates }
                    },
                    destination: {
                        name: item.destination.name,
                        location: { type: "Point", coordinates: item.destination.coordinates }
                    },
                    stopovers: item.stopovers.map((s) => ({
                        name: s.name,
                        location: { type: "Point", coordinates: s.coordinates }
                    })),
                    startsAt,
                    endsAt,
                    totalSeats: item.totalSeats,
                    maxBookableSeats: item.totalSeats - 1,
                    bookedSeats: 1,
                    availableSeats: item.totalSeats - 1,
                    luggageCapacity: 4,
                    bookedLuggage: 0,
                    availableLuggage: 4,
                    estimatedFare: item.estimatedFare,
                    bookingMode: item.bookingMode,
                    pickupRules: { maxPickupDistance: item.maxPickupDistance },
                    notes: item.notes,
                    status: "OPEN"
                });
            }
        }
    });

    console.log("Seeded BlaBlaCar-style A -> B rides successfully.");
    await mongoose.disconnect();
}

seed().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
});
