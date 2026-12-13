import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";

const seedAdmin = async () => {
    const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "";
    const name = process.env.ADMIN_NAME || "CabPool Admin";

    if (!email || !password) {
        throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set in .env");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const existing = await User.findOne({ email });
    if (existing) {
        if (!existing.roles.includes("ADMIN")) {
            existing.roles.push("ADMIN");
            existing.isEmailVerified = true;
            await existing.save();
        }
        console.log(`Admin already exists: ${email}`);
    } else {
        const passwordHash = await bcrypt.hash(password, 12);
        await User.create({
            name,
            email,
            passwordHash,
            age: 25,
            roles: ["ADMIN"],
            isEmailVerified: true
        });
        console.log(`Admin seeded: ${email}`);
    }

    await mongoose.disconnect();
};

seedAdmin().catch((err) => {
    console.error("Admin seed failed:", err.message);
    process.exit(1);
});
