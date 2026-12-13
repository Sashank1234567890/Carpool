import { useEffect, useState } from "react";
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
                <h1 className="text-lg font-bold text-slate-900">Notifications</h1>
                {items.some((n) => !n.isRead) && (
                    <button type="button" onClick={markAllRead} className="text-xs font-medium text-indigo-600 hover:underline">
                        Mark all read
                    </button>
                )}
            </div>

            {items.length === 0 ? (
                <EmptyState title="No notifications yet" />
            ) : (
                <div className="space-y-2.5">
                    {items.map((n) => (
                        <div
                            key={n._id}
                            className={`rounded-xl border p-3.5 shadow-sm ${n.isRead ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/50"}`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                                    <p className="mt-0.5 text-xs text-slate-700">{n.message}</p>
                                    <p className="mt-1 text-[11px] text-slate-400">{formatIST(n.createdAt)}</p>
                                </div>
                                {!n.isRead && (
                                    <button type="button" onClick={() => markRead(n._id)} className="text-xs font-medium text-indigo-600 hover:underline">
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
