import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomInt } from "crypto";

import User from "../models/User.js";
import Otp from "../models/Otp.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import DriverProfile from "../models/DriverProfile.js";
import Cab from "../models/Cab.js";
import sendEmail from "../services/email.service.js";
import { issueCsrfToken } from "../middleware/csrf.middleware.js";
import { isTrustedIndianCollegeDomain } from "../services/student-verification.service.js";
import { deleteObject, getPublicMediaUrl } from "../services/storage.service.js";
import { assertWithinPlanLimit } from "../services/tenant.service.js";

const OTP_PURPOSE = "EMAIL_VERIFICATION";

const createOtp = () => String(randomInt(100000, 1000000));

const createAndSendOtp = async email => {
    const otp = createOtp();
    const otpHash = await bcrypt.hash(otp, 10);

    const expiresAt = new Date(
        Date.now() +
        Number(process.env.OTP_EXPIRES_MINUTES || 10) * 60 * 1000
    );

    await Otp.findOneAndUpdate(
        {
            target: email,
            purpose: OTP_PURPOSE
        },
        {
            $set: {
                otpHash,
                expiresAt,
                attempts: 0
            }
        },
        {
            upsert: true,
            new: true,
            runValidators: true
        }
    );

    await sendEmail({
        to: email,
        subject: "Verify your CabPool account",
        text: `Your CabPool OTP is ${otp}. It expires in 10 minutes.`,
        html: `
            <h2>Welcome to CabPool</h2>
            <p>Your verification code:</p>
            <h1>${otp}</h1>
            <p>This code expires in 10 minutes.</p>
        `
    });
};

const createToken = user => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is missing.");
    }

    return jwt.sign(
        { sub: user._id.toString(), tenantId: user.tenantId?.toString() || null },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
};

const setAuthCookie = (res, token) => {
    res.cookie(
        process.env.COOKIE_NAME || "cabpool_token",
        token,
        {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: "/"
        }
    );
};

const getStudentBadgeInfo = async (email, tenant) => {
    const emailDomain = email.split("@")[1]?.toLowerCase() || "";
    const tenantDomains = Array.isArray(tenant?.verifiedEmailDomains) ? tenant.verifiedEmailDomains : [];
    const matchesTenant = emailDomain && tenantDomains.includes(emailDomain);
    const matches = matchesTenant || await isTrustedIndianCollegeDomain(emailDomain);
    return {
        isVerifiedStudent: matches,
        studentDomain: matches ? emailDomain : null
    };
};

const publicUser = user => ({
    id: user._id,
    tenantId: user.tenantId || null,
    name: user.name,
    email: user.email,
    age: user.age,
    gender: user.gender,
    roles: user.roles,
    isEmailVerified: user.isEmailVerified,
    isVerifiedStudent: Boolean(user.isVerifiedStudent),
    studentDomain: user.studentDomain || null,
    profilePhoto: getPublicMediaUrl(user.profilePhoto),
    photoStatus: user.photoStatus || "NONE",
    photoVerified: user.photoStatus === "APPROVED",
    privacy: user.privacy
});

export const register = async (req, res) => {
    let user;

    try {
        const {
            name,
            email,
            password,
            age,
            gender,
            role,
            phone,
            licenseNumber,
            licenseDocumentKey,
            licenseExpiryDate
        } = req.body;

        const existingUser = await User.findOne({ email }).setOptions({ skipTenantFilter: true });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        try {
            await assertWithinPlanLimit(req.tenant, "members");
        } catch (limitErr) {
            return res.status(limitErr.statusCode || 403).json({
                success: false,
                code: limitErr.code || "PLAN_LIMIT_REACHED",
                message: limitErr.message
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const selectedRole = role === "DRIVER" ? "DRIVER" : "RIDER";
        const { isVerifiedStudent, studentDomain } = await getStudentBadgeInfo(email, req.tenant);

        user = await User.create({
            tenantId: req.tenant?._id || null,
            name,
            email,
            passwordHash,
            age,
            gender,
            phone: phone || null,
            roles: [selectedRole],
            isVerifiedStudent,
            studentDomain
        });

        if (selectedRole === "DRIVER") {
            await DriverProfile.create({
                tenantId: req.tenant?._id || null,
                userId: user._id,
                licenseNumber,
                licenseDocumentKey,
                licenseExpiryDate,
                verificationStatus: "PENDING"
            });
        }

        await createAndSendOtp(email);

        return res.status(201).json({
            success: true,
            message: "Account created. Check your email for the verification code."
        });
    } catch (error) {
        if (user) {
            await User.deleteOne({ _id: user._id }).catch(() => {});
            await DriverProfile.deleteOne({ userId: user._id }).catch(() => {});
            await Otp.deleteOne({
                target: user.email,
                purpose: OTP_PURPOSE
            }).catch(() => {});
        }

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        if (error.message === "SMTP_NOT_CONFIGURED") {
            return res.status(503).json({
                success: false,
                message: "Email service is not configured."
            });
        }

        console.error("Registration failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Registration could not be completed."
        });
    }
};

export const verifyEmail = async (req, res) => {
    try {
        const { email, otp } = req.body;

        // Atomically count attempts and prevent more than five guesses.
        const record = await Otp.findOneAndUpdate(
            {
                target: email,
                purpose: OTP_PURPOSE,
                expiresAt: { $gt: new Date() },
                attempts: { $lt: 5 }
            },
            {
                $inc: { attempts: 1 }
            },
            { new: true }
        ).select("+otpHash");

        if (!record) {
            return res.status(400).json({
                success: false,
                message: "Invalid, expired or unavailable verification code."
            });
        }

        const valid = await bcrypt.compare(otp, record.otpHash);

        if (!valid) {
            return res.status(400).json({
                success: false,
                message: "Invalid, expired or unavailable verification code."
            });
        }

        const user = await User.findOneAndUpdate(
            {
                email,
                isEmailVerified: false,
                isDeleted: false
            },
            {
                $set: { isEmailVerified: true }
            },
            { new: true }
        ).setOptions({ skipTenantFilter: true });

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Account could not be verified."
            });
        }

        await Otp.deleteOne({ _id: record._id });

        return res.status(200).json({
            success: true,
            message: "Email verified successfully. You can now log in."
        });
    } catch (error) {
        console.error("Email verification failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Email verification failed."
        });
    }
};

export const resendOtp = async (req, res) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({
            email,
            isEmailVerified: false,
            isDeleted: false
        });

        if (!user) {
            return res.status(200).json({
                success: true,
                message: "If an unverified account exists, a new code will be sent."
            });
        }

        await createAndSendOtp(email);

        return res.status(200).json({
            success: true,
            message: "A new verification code has been sent."
        });
    } catch (error) {
        console.error("OTP resend failed:", error.message);

        return res.status(503).json({
            success: false,
            message: "Unable to send a verification code."
        });
    }
};

export const login = async (req, res) => {
    try {
        const rawIdentifier = (req.body.identifier || req.body.email || "").trim();
        const password = req.body.password;

        const query = rawIdentifier.includes("@")
            ? { email: rawIdentifier.toLowerCase(), isDeleted: false }
            : { phone: rawIdentifier.replace(/[\s-]/g, ""), isDeleted: false };

        const user = await User.findOne(query).setOptions({ skipTenantFilter: true }).select("+passwordHash +phone");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid credentials."
            });
        }

        if (user.suspendedAt) {
            return res.status(403).json({
                success: false,
                message: "This account is suspended."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        if (!user.isEmailVerified) {
            return res.status(403).json({
                success: false,
                message: "Please verify your email before logging in."
            });
        }

        if (user.roles.includes("DRIVER") && !user.roles.includes("ADMIN")) {
            const profile = await DriverProfile.findOne({ userId: user._id }).lean();
            if (!profile || profile.verificationStatus !== "APPROVED") {
                const statusText = profile?.verificationStatus || "PENDING";
                return res.status(403).json({
                    success: false,
                    message: `Driver account is ${statusText.toLowerCase()}. Admin verification is required before login.`
                });
            }
        }

        setAuthCookie(res, createToken(user));
        const csrfToken = issueCsrfToken(res);

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            csrfToken,
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Login failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
};

export const logout = async (req, res) => {
    res.clearCookie(
        process.env.COOKIE_NAME || "cabpool_token",
        {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/"
        }
    );
    res.clearCookie("cabpool_csrf", {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/"
    });

    return res.status(200).json({
        success: true,
        message: "Logged out successfully."
    });
};

export const getCsrfToken = async (req, res) => {
    const csrfToken = issueCsrfToken(res);
    return res.status(200).json({
        success: true,
        csrfToken
    });
};

export const getMe = async (req, res) => {
    return res.status(200).json({
        success: true,
        user: publicUser(req.user)
    });
};

export const deleteMe = async (req, res) => {
    try {
        const userId = req.user._id;
        const now = new Date();

        // Remove all user-uploaded photos & private documents from storage
        const [driverProf, cabs] = await Promise.all([
            DriverProfile.findOne({ userId }).select("licenseDocumentKey").lean(),
            Cab.find({ driverId: userId }).select("photos rcDocumentKey insuranceDocumentKey pucDocumentKey").lean()
        ]);

        if (req.user.profilePhoto) {
            await deleteObject(req.user.profilePhoto, false);
        }
        if (driverProf?.licenseDocumentKey?.startsWith("private-docs/")) {
            await deleteObject(driverProf.licenseDocumentKey, true);
        }
        for (const cab of cabs) {
            for (const p of cab.photos || []) {
                await deleteObject(p.key, false);
            }
            for (const docKey of [cab.rcDocumentKey, cab.insuranceDocumentKey, cab.pucDocumentKey]) {
                if (docKey?.startsWith("private-docs/")) {
                    await deleteObject(docKey, true);
                }
            }
        }

        await Trip.updateMany(
            { ownerId: userId, startsAt: { $gt: now }, status: { $in: ["OPEN", "FULL"] } },
            { $set: { status: "CANCELLED" } }
        );

        await Booking.updateMany(
            { riderId: userId, startsAt: { $gt: now }, status: { $in: ["REQUESTED", "ACCEPTED", "ARRIVING"] } },
            { $set: { status: "CANCELLED", cancellationReason: "Account deleted by user" } }
        );

        await User.findByIdAndUpdate(userId, {
            $set: {
                name: "Deleted User",
                email: `deleted_${userId.toString()}@deleted.local`,
                phone: null,
                profilePhoto: null,
                gender: "PREFER_NOT_TO_SAY",
                age: null,
                isVerifiedStudent: false,
                studentDomain: null,
                acceptedTripWindows: [],
                isDeleted: true
            }
        });

        res.clearCookie(process.env.COOKIE_NAME || "cabpool_token", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/"
        });
        res.clearCookie("cabpool_csrf", {
            httpOnly: false,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/"
        });

        return res.status(200).json({
            success: true,
            message: "Account deleted and personal details removed."
        });
    } catch (error) {
        console.error("Account deletion failed:", error.message);
        return res.status(500).json({
            success: false,
            message: "Could not delete account."
        });
    }
};

export const exportMyData = async (req, res) => {
    try {
        const userId = req.user._id;
        const [trips, bookings] = await Promise.all([
            Trip.find({ $or: [{ ownerId: userId }, { memberIds: userId }] }).lean(),
            Booking.find({ riderId: userId }).lean()
        ]);

        return res.status(200).json({
            success: true,
            data: {
                exportedAt: new Date().toISOString(),
                profile: publicUser(req.user),
                tripsCount: trips.length,
                bookingsCount: bookings.length,
                trips,
                bookings
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to export user data."
        });
    }
};
