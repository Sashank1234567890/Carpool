import { Inbox } from "lucide-react";
import { Button } from "./Button.jsx";

export function EmptyState({ icon: Icon = Inbox, title, description, actionLabel, onAction }) {
    return (
        <div className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-base font-bold text-[var(--text-primary)]">{title}</h2>
            {description && (
                <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">{description}</p>
            )}
            {actionLabel && onAction && (
                <Button className="mt-4" size="sm" onClick={onAction}>
                    {actionLabel}
                </Button>
            )}
        </div>
    );
}
