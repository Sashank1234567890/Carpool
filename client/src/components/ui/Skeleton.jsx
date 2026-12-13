import { cn } from "./utils.js";

export function Skeleton({ className }) {
    return (
        <div
            aria-hidden="true"
            className={cn("animate-pulse rounded-[var(--radius-input)] bg-[var(--surface-subtle)]", className)}
        />
    );
}
