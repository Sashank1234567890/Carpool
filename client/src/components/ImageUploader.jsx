import { useRef, useState } from "react";
import { Camera, UploadCloud } from "lucide-react";
import { apiUpload } from "../api/client.js";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export function ImageUploader({ endpoint, label = "Upload Photo", extraFields = {}, onUploaded }) {
    const inputRef = useRef(null);
    const [dragOver, setDragOver] = useState(false);
    const [preview, setPreview] = useState("");
    const [progress, setProgress] = useState(0);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");

    const processFile = async (file) => {
        if (!file) return;
        setError("");
        if (!ALLOWED_TYPES.has(file.type)) {
            setError("Only JPEG, PNG, or WebP images are allowed.");
            return;
        }
        if (file.size > MAX_BYTES) {
            setError("Image must be 5 MB or smaller.");
            return;
        }

        setPreview(URL.createObjectURL(file));
        setUploading(true);
        setProgress(0);
        try {
            const res = await apiUpload(endpoint, file, extraFields, setProgress);
            onUploaded?.(res.data);
        } catch (err) {
            setError(err.message);
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="space-y-2">
            <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    processFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    dragOver ? "border-indigo-500 bg-indigo-50" : "border-slate-300 bg-slate-50/70 hover:border-indigo-400"
                }`}
            >
                {preview ? (
                    <img src={preview} alt="Upload preview" className="mb-2 h-20 w-20 rounded-xl object-cover" />
                ) : (
                    <UploadCloud className="mb-1.5 h-6 w-6 text-indigo-500" />
                )}
                <p className="text-xs font-semibold text-slate-700">{label}</p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Camera className="h-3 w-3" />
                    Drag &amp; drop, browse, or use camera (JPEG/PNG/WebP, max 5 MB)
                </p>
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => processFile(e.target.files?.[0])}
                />
            </div>

            {uploading && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
                </div>
            )}
            {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}
        </div>
    );
}
