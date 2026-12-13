import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { StatusCodes } from "http-status-codes";

import protect from "../middleware/auth.middleware.js";
import AppError from "../utils/AppError.js";
import User from "../models/User.js";
import Cab from "../models/Cab.js";
import DriverProfile from "../models/DriverProfile.js";
import { processAndStoreImage, MAX_IMAGE_BYTES } from "../services/media.service.js";
import {
    deleteObject,
    getLocalObject,
    getPublicMediaUrl,
    getSignedPrivateUrl,
    verifySignedKey
} from "../services/storage.service.js";

const router = Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES }
});

const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many uploads. Please try again later." }
});

function handleUpload(req, res, next) {
    upload.single("image")(req, res, (err) => {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
            return next(new AppError("Image exceeds 5 MB limit", StatusCodes.BAD_REQUEST));
        }
        if (err) return next(err);
        next();
    });
}

// Public WebP serving (local dev storage)
router.get("/public/:type/:ownerId/:filename", async (req, res) => {
    try {
        const key = `${req.params.type}/${req.params.ownerId}/${req.params.filename}`;
        const buf = await getLocalObject(key, false);
        res.setHeader("Content-Type", "image/webp");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(buf);
    } catch {
        res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Image not found" });
    }
});

router.get("/public/:folder/:filename", async (req, res) => {
    try {
        const key = `${req.params.folder}/${req.params.filename}`;
        const buf = await getLocalObject(key, false);
        res.setHeader("Content-Type", "image/webp");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(buf);
    } catch {
        res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Image not found" });
    }
});

// Signed private document serving (owner or ADMIN only)
router.get("/private/:key", protect, async (req, res, next) => {
    try {
        const key = decodeURIComponent(req.params.key);
        const { exp, sig } = req.query;

        if (!verifySignedKey(key, exp, sig)) {
            return res.status(StatusCodes.FORBIDDEN).json({ success: false, message: "Invalid or expired signed URL" });
        }

        const isAdmin = req.user.roles?.includes("ADMIN");
        const isOwner = key.startsWith(`private-docs/${req.user._id.toString()}/`);

        if (!isAdmin && !isOwner) {
            return res.status(StatusCodes.FORBIDDEN).json({ success: false, message: "Not authorized to access private document" });
        }

        const buf = await getLocalObject(key, true);
        res.setHeader("Content-Type", "image/webp");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");
        res.send(buf);
    } catch {
        res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Document not found" });
    }
});

router.use(protect);

router.post("/profile-photo", uploadLimiter, handleUpload, async (req, res, next) => {
    try {
        const { key } = await processAndStoreImage(req.file?.buffer, {
            folder: `avatars/${req.user._id.toString()}`,
            maxDim: 512,
            isPrivate: false
        });

        const oldPhoto = req.user.profilePhoto;
        const isDriver = req.user.roles?.includes("DRIVER");

        const updatedUser = await User.findByIdAndUpdate(
            req.user._id,
            {
                $set: {
                    profilePhoto: key,
                    photoStatus: isDriver ? "PENDING" : "APPROVED",
                    photoRejectionReason: null,
                    photoVerifiedAt: isDriver ? null : new Date()
                }
            },
            { returnDocument: "after" }
        );

        if (isDriver) {
            await DriverProfile.updateOne(
                { userId: req.user._id, verificationStatus: "APPROVED" },
                { $set: { verificationStatus: "PENDING" } }
            );
        }

        if (oldPhoto && oldPhoto !== key) {
            await deleteObject(oldPhoto, false);
        }

        res.status(StatusCodes.CREATED).json({
            success: true,
            message: isDriver ? "Profile photo uploaded (pending admin review)" : "Profile photo updated",
            data: {
                key,
                url: getPublicMediaUrl(key),
                photoStatus: updatedUser.photoStatus
            }
        });
    } catch (error) {
        next(error);
    }
});

router.post("/cab-photo/:cabId", uploadLimiter, handleUpload, async (req, res, next) => {
    try {
        const cab = await Cab.findOne({ _id: req.params.cabId, driverId: req.user._id });
        if (!cab) {
            throw new AppError("Cab not found", StatusCodes.NOT_FOUND);
        }
        if ((cab.photos?.length || 0) >= 5) {
            throw new AppError("Maximum 5 photos allowed per cab", StatusCodes.BAD_REQUEST);
        }

        const { key } = await processAndStoreImage(req.file?.buffer, {
            folder: `cabs/${cab._id.toString()}`,
            maxDim: 1200,
            isPrivate: false
        });

        const isPrimary = cab.photos.length === 0 || req.body?.isPrimary === "true";
        if (isPrimary) {
            cab.photos.forEach((p) => { p.isPrimary = false; });
        }
        cab.photos.push({ key, isPrimary });
        cab.photoStatus = "PENDING";
        cab.verificationStatus = "PENDING";
        await cab.save();

        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Cab photo uploaded (pending admin review)",
            data: {
                key,
                url: getPublicMediaUrl(key),
                photos: cab.photos.map((p) => ({
                    key: p.key,
                    url: getPublicMediaUrl(p.key),
                    isPrimary: p.isPrimary
                }))
            }
        });
    } catch (error) {
        next(error);
    }
});

router.delete("/cab-photo/:cabId", async (req, res, next) => {
    try {
        const key = req.query.key;
        if (!key) {
            throw new AppError("Photo key is required", StatusCodes.BAD_REQUEST);
        }
        const cab = await Cab.findOne({ _id: req.params.cabId, driverId: req.user._id });
        if (!cab) {
            throw new AppError("Cab not found", StatusCodes.NOT_FOUND);
        }

        const idx = cab.photos.findIndex((p) => p.key === key);
        if (idx === -1) {
            throw new AppError("Photo not found on this cab", StatusCodes.NOT_FOUND);
        }

        cab.photos.splice(idx, 1);
        if (cab.photos.length > 0 && !cab.photos.some((p) => p.isPrimary)) {
            cab.photos[0].isPrimary = true;
        }
        cab.photoStatus = cab.photos.length === 0 ? "NONE" : "PENDING";
        cab.verificationStatus = "PENDING";
        await cab.save();

        await deleteObject(key, false);

        res.json({ success: true, message: "Cab photo removed" });
    } catch (error) {
        next(error);
    }
});

router.post("/private-doc", uploadLimiter, handleUpload, async (req, res, next) => {
    try {
        const { key } = await processAndStoreImage(req.file?.buffer, {
            folder: `private-docs/${req.user._id.toString()}`,
            maxDim: 1200,
            isPrivate: true
        });
        const signedUrl = await getSignedPrivateUrl(key, 300);

        res.status(StatusCodes.CREATED).json({
            success: true,
            message: "Private document uploaded",
            data: { key, signedUrl }
        });
    } catch (error) {
        next(error);
    }
});

export default router;
