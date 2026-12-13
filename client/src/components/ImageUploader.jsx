import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import Cropper from "react-easy-crop";
import { UploadCloud, Crop } from "lucide-react";
import { apiUpload } from "../api/client.js";
import { Button, Dialog, DialogContent, toast } from "./ui/index.js";

const MAX_BYTES = 5 * 1024 * 1024;

async function getCroppedBlob(imageSrc, pixelCrop) {
    const img = new Image();
    img.src = imageSrc;
    await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
    });
    const canvas = document.createElement("canvas");
    canvas.width = pixelCrop.width;
    canvas.height = pixelCrop.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(
        img,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        pixelCrop.width,
        pixelCrop.height
    );
    return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
}

export function ImageUploader({
    endpoint,
    label = "Upload Photo",
    extraFields = {},
    enableCrop = false,
    onUploaded
}) {
    const [preview, setPreview] = useState("");
    const [cropSrc, setCropSrc] = useState("");
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
    const [progress, setProgress] = useState(0);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");

    const uploadFile = async (fileOrBlob, fileName = "photo.webp") => {
        setError("");
        setUploading(true);
        setProgress(0);
        try {
            const fileObj = fileOrBlob instanceof File
                ? fileOrBlob
                : new File([fileOrBlob], fileName, { type: "image/webp" });
            const res = await apiUpload(endpoint, fileObj, extraFields, setProgress);
            setPreview(URL.createObjectURL(fileObj));
            toast.success("Photo uploaded & EXIF stripped");
            onUploaded?.(res.data);
        } catch (err) {
            setError(err.message || "Upload failed");
            toast.error(err.message || "Upload failed");
        } finally {
            setUploading(false);
        }
    };

    const onDrop = useCallback((acceptedFiles, rejectedFiles) => {
        if (rejectedFiles?.length > 0) {
            setError("Only JPEG, PNG, or WebP images up to 5 MB are allowed.");
            return;
        }
        const file = acceptedFiles[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        if (enableCrop) {
            setCropSrc(url);
        } else {
            uploadFile(file);
        }
    }, [enableCrop, endpoint, extraFields]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: { "image/jpeg": [], "image/png": [], "image/webp": [] },
        maxSize: MAX_BYTES,
        multiple: false
    });

    const handleConfirmCrop = async () => {
        if (!cropSrc || !croppedAreaPixels) return;
        const blob = await getCroppedBlob(cropSrc, croppedAreaPixels);
        setCropSrc("");
        if (blob) {
            await uploadFile(blob, "avatar.webp");
        }
    };

    return (
        <div className="space-y-2">
            <div
                {...getRootProps()}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed p-4 text-center transition-colors ${
                    isDragActive
                        ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                        : "border-[var(--border)] bg-[var(--surface-subtle)]/50 hover:border-[var(--primary)]"
                }`}
            >
                <input {...getInputProps()} aria-label={label} />
                {preview ? (
                    <img src={preview} alt="Uploaded preview" className="h-20 w-20 rounded-lg object-cover" />
                ) : (
                    <UploadCloud className="h-6 w-6 text-[var(--primary)]" aria-hidden="true" />
                )}
                <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                    Drag & drop or click · JPEG, PNG, WebP up to 5 MB
                </p>
            </div>

            {uploading && (
                <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div className="h-full bg-[var(--primary)] transition-all" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">Uploading & stripping EXIF... {progress}%</p>
                </div>
            )}

            {error && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{error}</p>}

            <Dialog open={Boolean(cropSrc)} onOpenChange={(o) => !o && setCropSrc("")}>
                <DialogContent title="Crop Avatar" description="Adjust your photo before uploading.">
                    <div className="relative h-64 w-full overflow-hidden rounded-lg bg-slate-900">
                        {cropSrc && (
                            <Cropper
                                image={cropSrc}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={(_area, pixels) => setCroppedAreaPixels(pixels)}
                            />
                        )}
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setCropSrc("")}>Cancel</Button>
                        <Button size="sm" onClick={handleConfirmCrop} loading={uploading}>
                            <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                            Save & Upload
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
