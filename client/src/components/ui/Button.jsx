import { forwardRef } from "react";
import { cva } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "./utils.js";

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-input)] text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
    {
        variants: {
            variant: {
                primary: "bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] shadow-xs",
                secondary: "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--border)]",
                outline: "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]",
                ghost: "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]",
                danger: "bg-[var(--danger)] text-white hover:opacity-90",
                accent: "bg-[var(--accent)] text-slate-950 hover:opacity-90"
            },
            size: {
                sm: "h-8 px-3 text-xs",
                md: "h-10 px-4 text-sm",
                lg: "h-11 px-5 text-base",
                icon: "h-9 w-9 p-0"
            }
        },
        defaultVariants: {
            variant: "primary",
            size: "md"
        }
    }
);

export const Button = forwardRef(function Button(
    { className, variant, size, loading = false, disabled, children, type = "button", ...props },
    ref
) {
    return (
        <button
            ref={ref}
            type={type}
            disabled={disabled || loading}
            className={cn(buttonVariants({ variant, size }), className)}
            {...props}
        >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {children}
        </button>
    );
});
