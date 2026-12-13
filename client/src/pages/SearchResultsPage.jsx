import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";

export function SearchResultsPage() {
    const [params] = useSearchParams();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [msg, setMsg] = useState("");

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiFetch(`/api/trips/search?${params.toString()}`);
            setItems(res.data?.items || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [params.toString()]);

    const handleJoin = async (tripId) => {
        setMsg("");
        setError("");
        try {
            await apiFetch(`/api/trips/${tripId}/join`, {
                method: "POST",
                body: JSON.stringify({ bags: Number(params.get("bagsNeeded") || 0) })
            });
            setMsg("Join request sent! Check My Trips or Trip Details for updates.");
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h1 className="text-lg font-bold text-slate-900">Matching Shared Rides</h1>
                <Link to="/" className="text-xs font-medium text-indigo-600 hover:underline">New Search</Link>
            </div>

            {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</p>}
            {error && <ErrorState message={error} onRetry={load} />}

            {loading ? (
                <LoadingState label="Searching matching trips..." />
            ) : items.length === 0 ? (
                <EmptyState title="No matching rides found" subtitle="Try widening your time window or posting a new trip." />
            ) : (
                <div className="space-y-3">
                    {items.map((item) => (
                        <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <p className="font-semibold text-slate-900">
                                        {item.pickupArea} → {item.destination}
                                    </p>
                                    <p className="text-xs text-slate-500">{formatIST(item.startsAt)}</p>
                                    <p className="mt-1 text-xs font-medium text-indigo-700">{item.reason}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-bold text-slate-900">₹{item.estimatedFare} total</p>
                                    <p className="text-xs text-slate-500">{item.availableSeats} seats left</p>
                                </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex gap-1.5">
                                    {item.studentsOnly && (
                                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                                            Students Only
                                        </span>
                                    )}
                                    {item.sameGenderOnly && (
                                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-medium text-purple-800">
                                            Same Gender
                                        </span>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <Link
                                        to={`/trips/${item.id}`}
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        Details
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => handleJoin(item.id)}
                                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                                    >
                                        Request to Join
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
