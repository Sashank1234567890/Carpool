import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import User from "../models/User.js";
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import Booking from "../models/Booking.js";
import Trip from "../models/Trip.js";
import Review from "../models/Review.js";
import StudentVerification from "../models/StudentVerification.js";

const DEMO_PASSWORD = "CabPool@123";

async function upsertUser({ name, email, phone, age, gender, roles, isVerifiedStudent = false, studentDomain = null, ratingAverage = 0, ratingCount = 0, password }) {
    const passwordHash = await bcrypt.hash(password || DEMO_PASSWORD, 12);
    return User.findOneAndUpdate(
        { email },
        {
            $set: {
                name,
                email,
                phone,
                age,
                gender,
                roles,
                isEmailVerified: true,
                isVerifiedStudent,
                studentDomain,
                ratingAverage,
                ratingCount,
                passwordHash,
                suspendedAt: null,
                isDeleted: false
            }
        },
        { upsert: true, returnDocument: "after" }
    );
}

async function seedDemo() {
    if (process.env.NODE_ENV === "production") {
        throw new Error("Refusing to run demo seed in production");
    }

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });

    const adminEmail = (process.env.ADMIN_EMAIL || "admin@cabpool.local").trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "Admin@CabPool123";
    const adminName = process.env.ADMIN_NAME || "CabPool Admin";

    // 1. Admin
    await upsertUser({
        name: adminName,
        email: adminEmail,
        phone: "9000000001",
        age: 30,
        gender: "PREFER_NOT_TO_SAY",
        roles: ["ADMIN"],
        password: adminPassword
    });

    // 2. Riders & Verified Indian Students
    const aarav = await upsertUser({
        name: "Aarav Sharma",
        email: "aarav@iitd.ac.in",
        phone: "9811111111",
        age: 21,
        gender: "MALE",
        roles: ["RIDER"],
        isVerifiedStudent: true,
        studentDomain: "iitd.ac.in"
    });

    const priya = await upsertUser({
        name: "Priya Verma",
        email: "priya@dtu.ac.in",
        phone: "9822222222",
        age: 20,
        gender: "FEMALE",
        roles: ["RIDER"],
        isVerifiedStudent: true,
        studentDomain: "dtu.ac.in"
    });

    const rohan = await upsertUser({
        name: "Rohan Mehta",
        email: "rohan@gmail.com",
        phone: "9833333333",
        age: 26,
        gender: "MALE",
        roles: ["RIDER"],
        isVerifiedStudent: false
    });

    // Pending student verification for Admin queue
    await StudentVerification.findOneAndUpdate(
        { userId: rohan._id },
        {
            $set: {
                collegeName: "Ashoka University",
                collegeEmail: "rohan.m@ashoka.edu.in",
                collegeDomain: "ashoka.edu.in",
                documentKey: "docs/ashoka-id-rohan.jpg",
                status: "PENDING"
            }
        },
        { upsert: true }
    );

    // 3. Pending Driver (cannot log in until Admin approves!)
    const pendingDriver = await upsertUser({
        name: "Vikram Singh (Pending)",
        email: "pending.driver@gmail.com",
        phone: "9844444444",
        age: 31,
        gender: "MALE",
        roles: ["DRIVER"]
    });

    await DriverProfile.findOneAndUpdate(
        { userId: pendingDriver._id },
        {
            $set: {
                licenseNumber: "DL01202500999",
                licenseDocumentKey: "docs/dl-vikram-pending.jpg",
                licenseExpiryDate: new Date(Date.now() + 86400_000 * 365 * 3),
                verificationStatus: "PENDING"
            }
        },
        { upsert: true }
    );

    // 4. Approved Drivers + Multiple Online Cabs across Delhi NCR
    const driverRaj = await upsertUser({
        name: "Rajesh Kumar",
        email: "driver.raj@gmail.com",
        phone: "9855555555",
        age: 34,
        gender: "MALE",
        roles: ["DRIVER"],
        ratingAverage: 4.9,
        ratingCount: 18
    });

    await DriverProfile.findOneAndUpdate(
        { userId: driverRaj._id },
        {
            $set: {
                licenseNumber: "DL04202200111",
                licenseDocumentKey: "docs/dl-raj.jpg",
                licenseExpiryDate: new Date(Date.now() + 86400_000 * 365 * 4),
                verificationStatus: "APPROVED"
            }
        },
        { upsert: true }
    );

    const cab1 = await Cab.findOneAndUpdate(
        { vehicleNumber: "DL01AB4321" },
        {
            $set: {
                driverId: driverRaj._id,
                vehicleModel: "Maruti Swift Dzire",
                vehicleType: "SEDAN",
                totalSeats: 4,
                luggageCapacity: 3,
                fare: 600,
                areaName: "IIT Delhi / Hauz Khas",
                rcDocumentKey: "docs/rc-dzire.jpg",
                verificationStatus: "APPROVED",
                status: "ACTIVE",
                isOnline: true,
                location: { type: "Point", coordinates: [77.1925, 28.5450] },
                lastLocationAt: new Date()
            }
        },
        { upsert: true, returnDocument: "after" }
    );

    const driverAmit = await upsertUser({
        name: "Amit Patel",
        email: "driver.amit@gmail.com",
        phone: "9866666666",
        age: 36,
        gender: "MALE",
        roles: ["DRIVER"],
        ratingAverage: 4.8,
        ratingCount: 24
    });

    await DriverProfile.findOneAndUpdate(
        { userId: driverAmit._id },
        {
            $set: {
                licenseNumber: "DL08202100222",
                licenseDocumentKey: "docs/dl-amit.jpg",
                licenseExpiryDate: new Date(Date.now() + 86400_000 * 365 * 4),
                verificationStatus: "APPROVED"
            }
        },
        { upsert: true }
    );

    const cab2 = await Cab.findOneAndUpdate(
        { vehicleNumber: "DL09XY7788" },
        {
            $set: {
                driverId: driverAmit._id,
                vehicleModel: "Toyota Innova Crysta",
                vehicleType: "SUV",
                totalSeats: 6,
                luggageCapacity: 5,
                fare: 1200,
                areaName: "DTU / Rohini Sector 17",
                rcDocumentKey: "docs/rc-innova.jpg",
                verificationStatus: "APPROVED",
                status: "ACTIVE",
                isOnline: true,
                location: { type: "Point", coordinates: [77.1180, 28.7495] },
                lastLocationAt: new Date()
            }
        },
        { upsert: true, returnDocument: "after" }
    );

    const driverSuresh = await upsertUser({
        name: "Suresh Yadav",
        email: "driver.suresh@gmail.com",
        phone: "9877777777",
        age: 29,
        gender: "MALE",
        roles: ["DRIVER"],
        ratingAverage: 4.7,
        ratingCount: 11
    });

    await DriverProfile.findOneAndUpdate(
        { userId: driverSuresh._id },
        {
            $set: {
                licenseNumber: "DL05202300333",
                licenseDocumentKey: "docs/dl-suresh.jpg",
                licenseExpiryDate: new Date(Date.now() + 86400_000 * 365 * 4),
                verificationStatus: "APPROVED"
            }
        },
        { upsert: true }
    );

    const extraCabs = [
        {
            vehicleNumber: "DL02CP1010",
            driverId: driverSuresh._id,
            vehicleModel: "Maruti WagonR",
            vehicleType: "HATCHBACK",
            totalSeats: 4,
            luggageCapacity: 2,
            fare: 420,
            areaName: "Connaught Place",
            coords: [77.2167, 28.6315]
        },
        {
            vehicleNumber: "DL01IG2020",
            driverId: driverRaj._id,
            vehicleModel: "Honda City",
            vehicleType: "SEDAN",
            totalSeats: 4,
            luggageCapacity: 3,
            fare: 750,
            areaName: "IGI Airport T3",
            coords: [77.0880, 28.5562]
        },
        {
            vehicleNumber: "UP16ND3030",
            driverId: driverAmit._id,
            vehicleModel: "Mahindra XUV700",
            vehicleType: "SUV",
            totalSeats: 6,
            luggageCapacity: 5,
            fare: 1100,
            areaName: "Noida Sector 62",
            coords: [77.3649, 28.6279]
        },
        {
            vehicleNumber: "HR26GG4040",
            driverId: driverSuresh._id,
            vehicleModel: "Tata Tiago EV",
            vehicleType: "HATCHBACK",
            totalSeats: 4,
            luggageCapacity: 2,
            fare: 480,
            areaName: "Gurgaon CyberHub",
            coords: [77.0888, 28.4950]
        }
    ];

    for (const c of extraCabs) {
        await Cab.findOneAndUpdate(
            { vehicleNumber: c.vehicleNumber },
            {
                $set: {
                    driverId: c.driverId,
                    vehicleModel: c.vehicleModel,
                    vehicleType: c.vehicleType,
                    totalSeats: c.totalSeats,
                    luggageCapacity: c.luggageCapacity,
                    fare: c.fare,
                    areaName: c.areaName,
                    rcDocumentKey: `docs/rc-${c.vehicleNumber}.jpg`,
                    verificationStatus: "APPROVED",
                    status: "ACTIVE",
                    isOnline: true,
                    location: { type: "Point", coordinates: c.coords },
                    lastLocationAt: new Date()
                }
            },
            { upsert: true }
        );
    }

    // Pending vehicle for Admin queue
    await Cab.findOneAndUpdate(
        { vehicleNumber: "DL03EF5566" },
        {
            $set: {
                driverId: driverRaj._id,
                vehicleModel: "Hyundai Aura",
                vehicleType: "SEDAN",
                totalSeats: 4,
                luggageCapacity: 2,
                fare: 550,
                rcDocumentKey: "docs/rc-aura-pending.jpg",
                verificationStatus: "PENDING",
                status: "ACTIVE",
                isOnline: false
            }
        },
        { upsert: true }
    );

    // 5. Multiple Accepted Shareable Bookings & Shared Trips (future windows)
    const futureStart1 = new Date(Date.now() + 2 * 3600_000);
    const futureEnd1 = new Date(Date.now() + 4 * 3600_000);
    const futureStart2 = new Date(Date.now() + 3 * 3600_000);
    const futureEnd2 = new Date(Date.now() + 5 * 3600_000);

    await Trip.deleteMany({ notes: { $in: ["[DEMO] IITD Airport Ride", "[DEMO] DTU Railway Ride", "[DEMO] Public CP Ride"] } });
    await Booking.deleteMany({ cancellationReason: "[DEMO]" });

    const b1 = await Booking.create({
        cabId: cab1._id,
        driverId: driverRaj._id,
        riderId: aarav._id,
        pickup: { name: "IIT Delhi Main Gate", location: { type: "Point", coordinates: [77.1925, 28.5450] } },
        drop: { name: "IGI Airport T3", location: { type: "Point", coordinates: [77.0880, 28.5562] } },
        startsAt: futureStart1,
        endsAt: futureEnd1,
        isShareable: true,
        studentsOnly: true,
        seatsRequested: 1,
        luggageRequested: 1,
        estimatedFare: 600,
        status: "ACCEPTED",
        cancellationReason: "[DEMO]"
    });

    const t1 = await Trip.create({
        ownerId: aarav._id,
        bookingId: b1._id,
        driverId: driverRaj._id,
        cabId: cab1._id,
        memberIds: [aarav._id],
        pickup: b1.pickup,
        destination: b1.drop,
        startsAt: futureStart1,
        endsAt: futureEnd1,
        totalSeats: 4,
        maxBookableSeats: 3,
        bookedSeats: 1,
        availableSeats: 3,
        luggageCapacity: 3,
        bookedLuggage: 1,
        availableLuggage: 2,
        estimatedFare: 600,
        studentsOnly: true,
        visibility: "COLLEGE_ONLY",
        notes: "[DEMO] IITD Airport Ride",
        status: "OPEN"
    });
    b1.tripId = t1._id;
    await b1.save();

    const b2 = await Booking.create({
        cabId: cab2._id,
        driverId: driverAmit._id,
        riderId: priya._id,
        pickup: { name: "DTU Campus Gate", location: { type: "Point", coordinates: [77.1180, 28.7495] } },
        drop: { name: "New Delhi Railway Station", location: { type: "Point", coordinates: [77.2219, 28.6428] } },
        startsAt: futureStart2,
        endsAt: futureEnd2,
        isShareable: true,
        studentsOnly: false,
        seatsRequested: 1,
        luggageRequested: 1,
        estimatedFare: 1200,
        status: "ACCEPTED",
        cancellationReason: "[DEMO]"
    });

    const t2 = await Trip.create({
        ownerId: priya._id,
        bookingId: b2._id,
        driverId: driverAmit._id,
        cabId: cab2._id,
        memberIds: [priya._id],
        pickup: b2.pickup,
        destination: b2.drop,
        startsAt: futureStart2,
        endsAt: futureEnd2,
        totalSeats: 6,
        maxBookableSeats: 5,
        bookedSeats: 1,
        availableSeats: 5,
        luggageCapacity: 5,
        bookedLuggage: 1,
        availableLuggage: 4,
        estimatedFare: 1200,
        studentsOnly: false,
        visibility: "PUBLIC",
        notes: "[DEMO] DTU Railway Ride",
        status: "OPEN"
    });
    b2.tripId = t2._id;
    await b2.save();

    console.log("Demo data seeded successfully!");
    await mongoose.disconnect();
}

seedDemo().catch((err) => {
    console.error("Demo seed failed:", err.message);
    process.exit(1);
});
