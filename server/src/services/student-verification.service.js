import bcrypt from "bcryptjs";
import { randomInt } from "crypto";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import AppError from "../utils/AppError.js";
import StudentVerification from "../models/StudentVerification.js";
import CollegeDomain from "../models/CollegeDomain.js";
import User from "../models/User.js";
import Otp from "../models/Otp.js";
import Notification from "../models/Notification.js";
import sendEmail from "./email.service.js";

const COLLEGE_OTP_PURPOSE = "COLLEGE_EMAIL_VERIFICATION";

// Standard Indian academic domain suffixes + well-known non-.ac.in Indian universities
const INDIAN_ACADEMIC_SUFFIXES = [".ac.in", ".edu.in", ".res.in", ".ernet.in"];
const KNOWN_INDIAN_COLLEGE_DOMAINS = new Set([
    "manipal.edu",
    "thapar.edu",
    "pilani.bits-pilani.ac.in",
    "goa.bits-pilani.ac.in",
    "hyderabad.bits-pilani.ac.in"
]);

export function matchesIndianAcademicPattern(domain) {
    const clean = (domain || "").trim().toLowerCase();
    if (!clean || !clean.includes(".")) return false;

    const envDomain = (process.env.COLLEGE_EMAIL_DOMAIN || "").trim().toLowerCase();
    if (envDomain && clean === envDomain) return true;

    if (KNOWN_INDIAN_COLLEGE_DOMAINS.has(clean)) return true;

    return INDIAN_ACADEMIC_SUFFIXES.some(
        suffix => clean.endsWith(suffix) && clean.length > suffix.length + 1
    );
}

export async function isTrustedIndianCollegeDomain(domain) {
    const clean = (domain || "").trim().toLowerCase();
    if (!clean) return false;
    if (matchesIndianAcademicPattern(clean)) return true;

    const exists = await CollegeDomain.exists({ domain: clean, isActive: true });
    return Boolean(exists);
}

export const requestCollegeOtpSchema = z.object({
    collegeName: z.string().trim().min(2).max(120),
    collegeEmail: z.string().trim().email().transform(v => v.toLowerCase())
});

export const verifyCollegeOtpSchema = z.object({
    collegeName: z.string().trim().min(2).max(120),
    collegeEmail: z.string().trim().email().transform(v => v.toLowerCase()),
    otp: z.string().regex(/^[0-9]{6}$/),
    documentKey: z.string().trim().min(3).max(300).optional()
});

export const submitStudentVerificationSchema = z.object({
    collegeName: z.string().trim().min(2).max(120),
    collegeEmail: z.string().trim().email().transform(v => v.toLowerCase()),
    documentKey: z.string().trim().min(3).max(300)
});

export const reviewStudentVerificationSchema = z.object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    rejectionReason: z.string().trim().max(500).optional(),
    trustDomain: z.boolean().optional().default(false)
}).refine(
    d => d.decision === "VERIFIED" || Boolean(d.rejectionReason),
    { message: "Rejection reason is required", path: ["rejectionReason"] }
);

export async function requestCollegeOtp(user, { collegeEmail, collegeName }) {
    if (user.isVerifiedStudent) {
        throw new AppError("You are already a verified student", StatusCodes.CONFLICT);
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(
        Date.now() + Number(process.env.OTP_EXPIRES_MINUTES || 10) * 60 * 1000
    );

    await Otp.findOneAndUpdate(
        { target: collegeEmail, purpose: COLLEGE_OTP_PURPOSE },
        { $set: { otpHash, expiresAt, attempts: 0 } },
        { upsert: true, returnDocument: "after", runValidators: true }
    );

    await sendEmail({
        to: collegeEmail,
        subject: "CabPool Student Verification OTP",
        text: `Your CabPool student verification code for ${collegeName} is ${otp}. It expires in 10 minutes.`
    });

    const domain = collegeEmail.split("@")[1]?.toLowerCase() || "";
    const autoEligible = await isTrustedIndianCollegeDomain(domain);

    return { autoEligible, domain };
}

export async function verifyCollegeOtp(user, { collegeName, collegeEmail, otp, documentKey }) {
    if (user.isVerifiedStudent) {
        throw new AppError("You are already a verified student", StatusCodes.CONFLICT);
    }

    const record = await Otp.findOneAndUpdate(
        {
            target: collegeEmail,
            purpose: COLLEGE_OTP_PURPOSE,
            expiresAt: { $gt: new Date() },
            attempts: { $lt: 5 }
        },
        { $inc: { attempts: 1 } },
        { returnDocument: "after" }
    ).select("+otpHash");

    if (!record) {
        throw new AppError("Invalid, expired or unavailable verification code", StatusCodes.BAD_REQUEST);
    }

    const valid = await bcrypt.compare(otp, record.otpHash);
    if (!valid) {
        throw new AppError("Invalid, expired or unavailable verification code", StatusCodes.BAD_REQUEST);
    }

    await Otp.deleteOne({ _id: record._id });

    const domain = collegeEmail.split("@")[1]?.toLowerCase() || "";
    const autoTrusted = await isTrustedIndianCollegeDomain(domain);

    if (autoTrusted) {
        await User.updateOne(
            { _id: user._id },
            { $set: { isVerifiedStudent: true, studentDomain: domain } }
        );

        const doc = await StudentVerification.findOneAndUpdate(
            { userId: user._id },
            {
                $set: {
                    collegeName,
                    collegeEmail,
                    collegeDomain: domain,
                    documentKey: documentKey || null,
                    status: "VERIFIED",
                    verifiedAt: new Date(),
                    rejectionReason: null
                }
            },
            { upsert: true, returnDocument: "after", runValidators: true }
        );

        return { autoVerified: true, verification: doc };
    }

    if (!documentKey) {
        throw new AppError(
            "This college domain is not auto-verified yet; please include your student ID documentKey for admin review",
            StatusCodes.BAD_REQUEST
        );
    }

    const doc = await StudentVerification.findOneAndUpdate(
        { userId: user._id },
        {
            $set: {
                collegeName,
                collegeEmail,
                collegeDomain: domain,
                documentKey,
                status: "PENDING",
                rejectionReason: null,
                reviewedBy: null,
                reviewedAt: null,
                verifiedAt: null
            }
        },
        { upsert: true, returnDocument: "after", runValidators: true }
    );

    return { autoVerified: false, verification: doc };
}

export async function submitStudentVerification(user, data) {
    if (user.isVerifiedStudent) {
        throw new AppError("You are already a verified student", StatusCodes.CONFLICT);
    }

    const collegeDomain = data.collegeEmail.split("@")[1]?.toLowerCase() || "";

    return StudentVerification.findOneAndUpdate(
        { userId: user._id },
        {
            $set: {
                collegeName: data.collegeName,
                collegeEmail: data.collegeEmail,
                collegeDomain,
                documentKey: data.documentKey,
                status: "PENDING",
                rejectionReason: null,
                reviewedBy: null,
                reviewedAt: null,
                verifiedAt: null
            }
        },
        { upsert: true, returnDocument: "after", runValidators: true }
    );
}

export async function getMyStudentVerification(userId) {
    return StudentVerification.findOne({ userId }).lean();
}

export async function listPendingStudentVerifications() {
    return StudentVerification.find({ status: "PENDING" })
        .populate("userId", "name email")
        .sort({ createdAt: 1 })
        .lean();
}

export async function reviewStudentVerification(adminId, verificationId, decision, rejectionReason, trustDomain = false) {
    const doc = await StudentVerification.findOne({ _id: verificationId, status: "PENDING" });
    if (!doc) {
        throw new AppError("Pending student verification not found", StatusCodes.NOT_FOUND);
    }

    doc.status = decision;
    doc.reviewedBy = adminId;
    doc.reviewedAt = new Date();
    if (decision === "VERIFIED") {
        doc.verifiedAt = new Date();
        doc.rejectionReason = null;
        await User.updateOne(
            { _id: doc.userId },
            {
                $set: {
                    isVerifiedStudent: true,
                    studentDomain: doc.collegeDomain
                }
            }
        );

        if (trustDomain && doc.collegeDomain) {
            await CollegeDomain.findOneAndUpdate(
                { domain: doc.collegeDomain },
                {
                    $set: {
                        collegeName: doc.collegeName,
                        country: "IN",
                        isActive: true,
                        addedBy: adminId
                    }
                },
                { upsert: true }
            );
        }
    } else {
        doc.rejectionReason = rejectionReason;
    }
    await doc.save();

    await Notification.create({
        userId: doc.userId,
        type: "VERIFICATION",
        title: decision === "VERIFIED" ? "Student Badge Approved" : "Student Verification Rejected",
        message: decision === "VERIFIED"
            ? `Your student status for ${doc.collegeName} is now verified.`
            : `Your student verification was rejected: ${rejectionReason}`,
        referenceId: doc._id
    });

    return doc;
}
