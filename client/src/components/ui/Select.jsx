import { forwardRef, useId } from "react";
import { cn } from "./utils.js";

export const Select = forwardRef(function Select(
    { label, error, className, id, children, ...props },
    ref
) {
    const generatedId = useId();
    const selectId = id || generatedId;

    return (
        <div className="space-y-1.5 w-full">
            {label && (
                <label
                    htmlFor={selectId}
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                    {label}
                </label>
            )}
            <select
                ref={ref}
                id={selectId}
                aria-invalid={error ? "true" : undefined}
                className={cn(
                    "w-full h-10 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]",
                    "focus:border-[var(--primary)] focus:outline-none",
                    error && "border-[var(--danger)]",
                    className
                )}
                {...props}
            >
                {children}
            </select>
            {error && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{error}</p>}
        </div>
    );
});
