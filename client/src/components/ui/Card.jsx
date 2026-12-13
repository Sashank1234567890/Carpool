import { cn } from "./utils.js";

export function Card({ className, children, ...props }) {
    return (
        <div
            className={cn(
                "rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]",
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
}

export function CardHeader({ className, children }) {
    return <div className={cn("px-5 pt-5 pb-3", className)}>{children}</div>;
}

export function CardTitle({ className, as: Tag = "h2", children }) {
    return <Tag className={cn("font-display text-base font-bold text-[var(--text-primary)]", className)}>{children}</Tag>;
}

export function CardDescription({ className, children }) {
    return <p className={cn("mt-1 text-xs text-[var(--text-secondary)]", className)}>{children}</p>;
}

export function CardContent({ className, children }) {
    return <div className={cn("px-5 pb-5", className)}>{children}</div>;
}

export function CardFooter({ className, children }) {
    return (
        <div className={cn("flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3.5", className)}>
            {children}
        </div>
    );
}
