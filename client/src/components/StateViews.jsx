export function LoadingState({ label = "Loading..." }) {
    return (
        <div role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            {label}
        </div>
    );
}

export function EmptyState({ title = "Nothing here yet", subtitle }) {
    return (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="font-medium text-slate-700">{title}</p>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
    );
}

export function ErrorState({ message, onRetry }) {
    return (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-medium">{message || "Something went wrong"}</p>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                    Try again
                </button>
            )}
        </div>
    );
}
