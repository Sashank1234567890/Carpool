import fs from "fs/promises";
import path from "path";
import { createHmac, timingSafeEqual } from "crypto";
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const LOCAL_ROOT = path.resolve(process.cwd(), "uploads");

function getProvider() {
    return (process.env.STORAGE_PROVIDER || "local").toLowerCase();
}

function getS3Client() {
    return new S3Client({
        region: process.env.S3_REGION || "ap-south-1",
        ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}),
        credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY || "",
            secretAccessKey: process.env.S3_SECRET_KEY || ""
        }
    });
}

function signKey(key, expUnix) {
    const secret = process.env.JWT_SECRET || "dev_media_secret";
    return createHmac("sha256", secret).update(`${key}:${expUnix}`).digest("hex");
}

export function verifySignedKey(key, expStr, sig) {
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
        return false;
    }
    const expected = signKey(key, exp);
    if (!sig || sig.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

export async function putObject({ key, buffer, contentType = "image/webp", isPrivate = false }) {
    if (getProvider() === "s3") {
        const s3 = getS3Client();
        await s3.send(new PutObjectCommand({
            Bucket: process.env.S3_BUCKET,
            Key: `${isPrivate ? "private" : "public"}/${key}`,
            Body: buffer,
            ContentType: contentType
        }));
        return key;
    }

    const bucketDir = isPrivate ? "private" : "public";
    const fullPath = path.join(LOCAL_ROOT, bucketDir, key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
    return key;
}

export async function getLocalObject(key, isPrivate = false) {
    const bucketDir = isPrivate ? "private" : "public";
    const safeKey = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    const fullPath = path.join(LOCAL_ROOT, bucketDir, safeKey);
    return fs.readFile(fullPath);
}

export async function deleteObject(key, isPrivate = false) {
    if (!key) return;
    if (getProvider() === "s3") {
        const s3 = getS3Client();
        await s3.send(new DeleteObjectCommand({
            Bucket: process.env.S3_BUCKET,
            Key: `${isPrivate ? "private" : "public"}/${key}`
        })).catch(() => {});
        return;
    }

    const bucketDir = isPrivate ? "private" : "public";
    const safeKey = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    const fullPath = path.join(LOCAL_ROOT, bucketDir, safeKey);
    await fs.unlink(fullPath).catch(() => {});
}

export async function getSignedPrivateUrl(key, expiresInSeconds = 300) {
    if (!key) return null;
    if (getProvider() === "s3") {
        const s3 = getS3Client();
        return getSignedUrl(
            s3,
            new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: `private/${key}` }),
            { expiresIn: expiresInSeconds }
        );
    }

    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = signKey(key, exp);
    return `/api/media/private/${encodeURIComponent(key)}?exp=${exp}&sig=${sig}`;
}

export function getPublicMediaUrl(key) {
    if (!key) return null;
    if (key.startsWith("http://") || key.startsWith("https://")) return key;
    if (getProvider() === "s3" && process.env.S3_PUBLIC_BASE_URL) {
        return `${process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, "")}/public/${key}`;
    }
    return `/api/media/public/${key}`;
}
