import { randomUUID } from "crypto";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";
import { StatusCodes } from "http-status-codes";

import AppError from "../utils/AppError.js";
import { putObject } from "./storage.service.js";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Validates real magic bytes, strips all EXIF/GPS metadata, resizes,
 * re-encodes as WebP, and stores under an unguessable random key.
 */
export async function processAndStoreImage(buffer, { folder = "misc", maxDim = 1200, isPrivate = false } = {}) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new AppError("Image file is required", StatusCodes.BAD_REQUEST);
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
        throw new AppError("Image exceeds 5 MB limit", StatusCodes.BAD_REQUEST);
    }

    const detected = await fileTypeFromBuffer(buffer);
    if (!detected || !ALLOWED_MIME.has(detected.mime)) {
        throw new AppError("Only valid JPEG, PNG, or WebP images are allowed", StatusCodes.BAD_REQUEST);
    }

    let webpBuffer;
    try {
        // .rotate() auto-orients from EXIF then .webp() strips all metadata including GPS
        webpBuffer = await sharp(buffer)
            .rotate()
            .resize(maxDim, maxDim, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: 82 })
            .toBuffer();
    } catch {
        throw new AppError("Corrupted or unreadable image file", StatusCodes.BAD_REQUEST);
    }

    const key = `${folder}/${randomUUID()}.webp`;
    await putObject({ key, buffer: webpBuffer, contentType: "image/webp", isPrivate });

    return { key, size: webpBuffer.length };
}
