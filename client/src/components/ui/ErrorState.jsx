import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "./Button.jsx";

export function ErrorState({ title = "Something went wrong", message, onRetry }) {
    return (
        <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-[var(--danger)]/30 bg-[var(--danger-soft)]/40 px-6 py-8 text-center"
        >
            <AlertCircle className="h-8 w-8 text-[var(--danger)]" aria-hidden="true" />
            <h2 className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">{title}</h2>
            {message && <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">{message}</p>}
            {onRetry && (
                <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Try again
                </Button>
            )}
        </div>
    );
}
