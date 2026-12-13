import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import AppError from "../utils/AppError.js";
import StudentVerification from "../models/StudentVerification.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";

export const submitStudentVerificationSchema = z.object({
    collegeName: z.string().trim().min(2).max(120),
    collegeEmail: z.string().trim().email().transform(v => v.toLowerCase()),
    documentKey: z.string().trim().min(3).max(300)
});

export const reviewStudentVerificationSchema = z.object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    rejectionReason: z.string().trim().max(500).optional()
}).refine(
    d => d.decision === "VERIFIED" || Boolean(d.rejectionReason),
    { message: "Rejection reason is required", path: ["rejectionReason"] }
);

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

export async function reviewStudentVerification(adminId, verificationId, decision, rejectionReason) {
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
