import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Clock, MessageSquare, ShieldCheck, Sparkles, Users } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { resolveLocationCoords } from "../utils/locations.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";

export function SearchResultsPage() {
    const [params] = useSearchParams();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [msg, setMsg] = useState("");
    const [activeJoinId, setActiveJoinId] = useState(null);
    const [customPickup, setCustomPickup] = useState(params.get("pickup") || "");
    const [joinMessage, setJoinMessage] = useState("");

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
            const customDrop = params.get("destination") || "";
            const customPickupCoords = resolveLocationCoords(customPickup);
            const customDropCoords = resolveLocationCoords(customDrop);
            await apiFetch(`/api/trips/${tripId}/join`, {
                method: "POST",
                body: JSON.stringify({
                    bags: Number(params.get("bagsNeeded") || 0),
                    customPickup,
                    customDrop,
                    ...(customPickupCoords ? { customPickupCoords } : {}),
                    ...(customDropCoords ? { customDropCoords } : {}),
                    message: joinMessage
                })
            });
            setActiveJoinId(null);
            setJoinMessage("");
            setMsg("Ride request sent to the driver with your pickup note!");
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Available Shared Rides</h1>
                    <p className="text-xs text-slate-500">Matched by route proximity, time overlap, and confirmed seats.</p>
                </div>
                <Link to="/" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-600 shadow-2xs hover:bg-slate-50">
                    New Search
                </Link>
            </div>

            {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
            {error && <ErrorState message={error} onRetry={load} />}

            {loading ? (
                <LoadingState label="Searching matching rides..." />
            ) : items.length === 0 ? (
                <EmptyState title="No matching rides found" subtitle="Try widening your radius (up to 30 km) or time window on Home." />
            ) : (
                <div className="space-y-3">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className={`rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md ${
                                item.isStudentHighlight
                                    ? "border-emerald-300 ring-1 ring-emerald-200"
                                    : "border-slate-200/80 hover:border-indigo-200"
                            }`}
                        >
                            {item.isStudentHighlight && (
                                <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    Highlighted Student Ride • Same Community
                                </div>
                            )}
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="flex gap-3">
                                    <div className="flex flex-col items-center pt-1.5">
                                        <span className="h-2.5 w-2.5 rounded-full border-2 border-indigo-600 bg-white" />
                                        <span className="my-0.5 h-7 w-0.5 bg-indigo-200" />
                                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-sm font-bold text-slate-900">{item.pickupArea}</p>
                                        <p className="text-sm font-bold text-slate-900">{item.destination}</p>
                                        <p className="inline-flex items-center gap-1 pt-1 text-xs text-slate-500">
                                            <Clock className="h-3.5 w-3.5" />
                                            {formatIST(item.startsAt)}
                                        </p>
                                    </div>
                                </div>

                                <div className="text-right">
                                    <p className="text-lg font-extrabold text-indigo-700">
                                        ~₹{item.estimatedRiderFare ?? item.estimatedFare}
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500">your segment share</p>
                                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                                        <Users className="h-3.5 w-3.5" />
                                        {item.availableSeats} seats left
                                    </p>
                                </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                        <Sparkles className="h-3 w-3" />
                                        {item.reason}
                                    </span>
                                    {item.isInBetween && (
                                        <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
                                            In-between Corridor
                                        </span>
                                    )}
                                    {item.studentsOnly && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                                            <ShieldCheck className="h-3 w-3" />
                                            Students Only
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
                                        onClick={() => setActiveJoinId(activeJoinId === item.id ? null : item.id)}
                                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
                                    >
                                        <MessageSquare className="h-3.5 w-3.5" />
                                        Request Seat
                                    </button>
                                </div>
                            </div>

                            {activeJoinId === item.id && (
                                <div className="mt-3 space-y-2 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3">
                                    <input
                                        placeholder="Your pickup point (e.g. Hauz Khas Metro Gate 2)"
                                        value={customPickup}
                                        onChange={(e) => setCustomPickup(e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                                    />
                                    <input
                                        placeholder="Message to driver (e.g. Can you pick me up along the route?)"
                                        value={joinMessage}
                                        onChange={(e) => setJoinMessage(e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                                    />
                                    <div className="flex justify-end gap-2">
                                        <button type="button" onClick={() => setActiveJoinId(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600">
                                            Cancel
                                        </button>
                                        <button type="button" onClick={() => handleJoin(item.id)} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">
                                            Send Request
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
