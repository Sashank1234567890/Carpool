import { AlertCircle, Inbox, Loader2 } from "lucide-react";

export function LoadingState({ label = "Loading..." }) {
    return (
        <div role="status" className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-6 text-sm font-medium text-slate-500 shadow-2xs">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            <span>{label}</span>
        </div>
    );
}

export function EmptyState({ title = "Nothing here yet", subtitle }) {
    return (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
            <Inbox className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            <p className="text-sm font-bold text-slate-700">{title}</p>
            {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
    );
}

export function ErrorState({ message, onRetry }) {
    return (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <p className="font-semibold">{message || "Something went wrong"}</p>
            </div>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                    Try again
                </button>
            )}
        </div>
    );
}
