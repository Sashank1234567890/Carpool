import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";

export function NotificationsPage() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiFetch("/api/notifications");
            setItems(res.data?.items || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const markAllRead = async () => {
        await apiFetch("/api/notifications/read-all", { method: "PATCH", body: JSON.stringify({}) });
        await load();
    };

    const markRead = async (id) => {
        await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH", body: JSON.stringify({}) });
        await load();
    };

    if (loading) return <LoadingState label="Loading notifications..." />;
    if (error) return <ErrorState message={error} onRetry={load} />;

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900">
                    <Bell className="h-5 w-5 text-indigo-600" />
                    Notifications
                </h1>
                {items.some((n) => !n.isRead) && (
                    <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                    </button>
                )}
            </div>

            {items.length === 0 ? (
                <EmptyState title="All caught up!" subtitle="Trip, booking, and safety alerts will appear here." />
            ) : (
                <div className="space-y-2.5">
                    {items.map((n) => (
                        <div
                            key={n._id}
                            className={`rounded-2xl border p-4 shadow-2xs ${n.isRead ? "border-slate-200/80 bg-white" : "border-indigo-200 bg-indigo-50/50"}`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                                    <p className="mt-0.5 text-xs text-slate-700">{n.message}</p>
                                    <p className="mt-1.5 text-[11px] text-slate-400">{formatIST(n.createdAt)}</p>
                                </div>
                                {!n.isRead && (
                                    <button type="button" onClick={() => markRead(n._id)} className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-indigo-600 shadow-2xs hover:bg-indigo-50">
                                        Mark read
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
