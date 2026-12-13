import { cva } from "class-variance-authority";
import { CheckCircle2, AlertTriangle, XCircle, Clock, Users, ShieldCheck, Info } from "lucide-react";
import { cn } from "./utils.js";

const badgeVariants = cva(
    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
    {
        variants: {
            variant: {
                default: "bg-[var(--surface-subtle)] text-[var(--text-secondary)]",
                open: "bg-[var(--success-soft)] text-[var(--success)]",
                full: "bg-[var(--warning-soft)] text-[var(--warning)]",
                cancelled: "bg-[var(--danger-soft)] text-[var(--danger)]",
                pending: "bg-[var(--info-soft)] text-[var(--info)]",
                shared: "bg-[var(--accent-soft)] text-[var(--warning)]",
                verified: "bg-[var(--primary-soft)] text-[var(--primary)]"
            }
        },
        defaultVariants: {
            variant: "default"
        }
    }
);

const ICONS = {
    open: CheckCircle2,
    full: AlertTriangle,
    cancelled: XCircle,
    pending: Clock,
    shared: Users,
    verified: ShieldCheck,
    default: Info
};

export function Badge({ variant = "default", showIcon = true, className, children }) {
    const Icon = ICONS[variant] || Info;
    return (
        <span className={cn(badgeVariants({ variant }), className)}>
            {showIcon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
            <span>{children}</span>
        </span>
    );
}
