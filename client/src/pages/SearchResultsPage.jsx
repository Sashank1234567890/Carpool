import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowRight, Clock, ShieldCheck, Sparkles, Users } from "lucide-react";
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
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Matching Shared Rides</h1>
                <Link to="/" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-600 shadow-2xs hover:bg-slate-50">
                    New Search
                </Link>
            </div>

            {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
            {error && <ErrorState message={error} onRetry={load} />}

            {loading ? (
                <LoadingState label="Searching matching trips..." />
            ) : items.length === 0 ? (
                <EmptyState title="No matching rides found" subtitle="Try widening your time window or booking a shareable cab from Home." />
            ) : (
                <div className="space-y-3">
                    {items.map((item) => (
                        <div key={item.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1">
                                    <p className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                                        <span>{item.pickupArea}</span>
                                        <ArrowRight className="h-4 w-4 text-indigo-500" />
                                        <span>{item.destination}</span>
                                    </p>
                                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                                        <Clock className="h-3.5 w-3.5" />
                                        {formatIST(item.startsAt)}
                                    </p>
                                    <p className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                                        <Sparkles className="h-3 w-3" />
                                        {item.reason}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-base font-extrabold text-indigo-700">
                                        ~₹{item.estimatedRiderFare ?? item.estimatedFare} <span className="text-[11px] font-medium text-slate-500">your share</span>
                                    </p>
                                    <p className="text-[11px] text-slate-400">Cab total: ₹{item.estimatedFare}</p>
                                    <p className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                        <Users className="h-3.5 w-3.5" />
                                        {item.availableSeats} seats left
                                    </p>
                                </div>
                            </div>

                            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                                <div className="flex flex-wrap gap-1.5">
                                    {item.isInBetween && (
                                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                                            In-between Corridor
                                        </span>
                                    )}
                                    {item.studentsOnly && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                                            <ShieldCheck className="h-3 w-3" />
                                            Students Only
                                        </span>
                                    )}
                                    {item.sameGenderOnly && (
                                        <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-semibold text-purple-800">
                                            Same Gender
                                        </span>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <Link
                                        to={`/trips/${item.id}`}
                                        className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        Details
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => handleJoin(item.id)}
                                        className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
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
