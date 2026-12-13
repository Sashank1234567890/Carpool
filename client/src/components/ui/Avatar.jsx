import { useState } from "react";
import { cn } from "./utils.js";

const SIZES = {
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-14 w-14 text-base",
    xl: "h-20 w-20 text-xl"
};

export function Avatar({ src, name = "User", size = "md", className }) {
    const [failed, setFailed] = useState(false);
    const initials = String(name || "U")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join("");

    return (
        <div
            className={cn(
                "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary-soft)] font-display font-bold text-[var(--primary)]",
                SIZES[size] || SIZES.md,
                className
            )}
        >
            {src && !failed ? (
                <img
                    src={src}
                    alt={name}
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className="h-full w-full object-cover"
                />
            ) : (
                <span aria-hidden="true">{initials || "U"}</span>
            )}
        </div>
    );
}
