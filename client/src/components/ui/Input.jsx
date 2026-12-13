import { forwardRef, useId } from "react";
import { cn } from "./utils.js";

export const Input = forwardRef(function Input(
    { label, error, hint, className, id, ...props },
    ref
) {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
        <div className="space-y-1.5 w-full">
            {label && (
                <label
                    htmlFor={inputId}
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                    {label}
                </label>
            )}
            <input
                ref={ref}
                id={inputId}
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? errorId : hint ? hintId : undefined}
                className={cn(
                    "w-full h-10 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors",
                    "focus:border-[var(--primary)] focus:outline-none",
                    error && "border-[var(--danger)]",
                    className
                )}
                {...props}
            />
            {hint && !error && (
                <p id={hintId} className="text-xs text-[var(--text-muted)]">{hint}</p>
            )}
            {error && (
                <p id={errorId} role="alert" className="text-xs font-medium text-[var(--danger)]">{error}</p>
            )}
        </div>
    );
});
