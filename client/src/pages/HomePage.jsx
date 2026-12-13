import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { MapPin, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";
import { CabMap } from "../components/CabMap.jsx";
import { CabCarousel } from "../components/CabCarousel.jsx";
import { DateTimePicker } from "../components/DateTimePicker.jsx";

export function HomePage() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [search, setSearch] = useState({
        destination: "",
        pickup: "",
        startsAt: new Date(Date.now() + 3600_000),
        endsAt: new Date(Date.now() + 7200_000),
        seatsNeeded: 1,
        bagsNeeded: 0,
        studentsOnly: false
    });

    const [cabs, setCabs] = useState([]);
    const [loadingCabs, setLoadingCabs] = useState(true);
    const [cabError, setCabError] = useState("");
    const [bookingMsg, setBookingMsg] = useState("");

    const loadCabs = async () => {
        setLoadingCabs(true);
        setCabError("");
        try {
            const res = await apiFetch("/api/drivers/cabs/online");
            setCabs(res.data || []);
        } catch (err) {
            setCabError(err.message);
        } finally {
            setLoadingCabs(false);
        }
    };

    useEffect(() => {
        if (user) loadCabs();
    }, [user]);

    const handleSearch = (e) => {
        e.preventDefault();
        const params = new URLSearchParams({
            destination: search.destination,
            pickup: search.pickup,
            startsAt: search.startsAt.toISOString(),
            endsAt: search.endsAt.toISOString(),
            seatsNeeded: String(search.seatsNeeded),
            bagsNeeded: String(search.bagsNeeded),
            studentsOnly: String(search.studentsOnly)
        });
        navigate(`/search?${params.toString()}`);
    };

    const bookCab = async (cab, isShareable) => {
        setBookingMsg("");
        setCabError("");
        try {
            await apiFetch("/api/bookings", {
                method: "POST",
                body: JSON.stringify({
                    cabId: cab.id,
                    pickup: { name: search.pickup || "Pickup Area", coordinates: [77.13, 28.81] },
                    drop: { name: search.destination || "Destination", coordinates: [77.08, 28.55] },
                    startsAt: search.startsAt.toISOString(),
                    endsAt: search.endsAt.toISOString(),
                    isShareable,
                    studentsOnly: isShareable && search.studentsOnly,
                    seatsRequested: Number(search.seatsNeeded),
                    luggageRequested: Number(search.bagsNeeded)
                })
            });
            setBookingMsg(`Booking requested for ${cab.vehicleModel}! Check My Trips for driver updates.`);
        } catch (err) {
            setCabError(err.message);
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <section className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-700 px-5 pb-12 pt-6 text-white shadow-md sm:px-7 sm:pt-8">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold backdrop-blur">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Smart cab sharing • Exact rupee splits</span>
                    </div>
                    <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                        Where are you headed?
                    </h1>
                    <p className="mt-1 text-xs text-indigo-100 sm:text-sm">
                        Find matching shared rides or book a verified cab and repost free seats.
                    </p>
                </section>

                <section className="-mt-7 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-lg shadow-slate-200/60 sm:mx-2 sm:p-6">
                    <form onSubmit={handleSearch} className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <label htmlFor="pickup" className="block text-xs font-semibold text-slate-700">Pickup Area</label>
                                <div className="relative mt-1">
                                    <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                    <input
                                        id="pickup"
                                        placeholder="e.g. Campus Gate 1"
                                        value={search.pickup}
                                        onChange={(e) => setSearch({ ...search, pickup: e.target.value })}
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="destination" className="block text-xs font-semibold text-slate-700">Destination</label>
                                <div className="relative mt-1">
                                    <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-indigo-500" />
                                    <input
                                        id="destination"
                                        required
                                        placeholder="e.g. IGI Airport"
                                        value={search.destination}
                                        onChange={(e) => setSearch({ ...search, destination: e.target.value })}
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid gap-4 rounded-2xl border border-slate-100 bg-slate-50/60 p-3 sm:grid-cols-2 sm:p-4">
                            <DateTimePicker
                                id="startsAt"
                                label="Earliest Departure"
                                value={search.startsAt}
                                onChange={(d) => setSearch({ ...search, startsAt: d })}
                            />
                            <DateTimePicker
                                id="endsAt"
                                label="Latest Departure"
                                value={search.endsAt}
                                onChange={(d) => setSearch({ ...search, endsAt: d })}
                            />
                        </div>

                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div>
                                    <label htmlFor="seatsNeeded" className="block text-xs font-semibold text-slate-700">Seats</label>
                                    <input
                                        id="seatsNeeded"
                                        type="number"
                                        min={1}
                                        max={6}
                                        value={search.seatsNeeded}
                                        onChange={(e) => setSearch({ ...search, seatsNeeded: Number(e.target.value) })}
                                        className="mt-1 w-20 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="bagsNeeded" className="block text-xs font-semibold text-slate-700">Bags</label>
                                    <input
                                        id="bagsNeeded"
                                        type="number"
                                        min={0}
                                        max={10}
                                        value={search.bagsNeeded}
                                        onChange={(e) => setSearch({ ...search, bagsNeeded: Number(e.target.value) })}
                                        className="mt-1 w-20 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
                                    />
                                </div>
                            </div>

                            {user?.isVerifiedStudent && (
                                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                                    <input
                                        type="checkbox"
                                        checked={search.studentsOnly}
                                        onChange={(e) => setSearch({ ...search, studentsOnly: e.target.checked })}
                                        className="accent-emerald-600"
                                    />
                                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                    Verified students only
                                </label>
                            )}
                        </div>

                        <button
                            type="submit"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                            <Search className="h-4 w-4" />
                            Search Matching Rides
                        </button>
                    </form>
                </section>
            </div>

            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <h2 className="text-base font-bold text-slate-900">Online Cabs Nearby</h2>
                    </div>
                    <button
                        type="button"
                        onClick={loadCabs}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh
                    </button>
                </div>

                {bookingMsg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{bookingMsg}</p>}
                {cabError && <ErrorState message={cabError} onRetry={loadCabs} />}

                {loadingCabs ? (
                    <LoadingState label="Finding online cabs..." />
                ) : cabs.length === 0 ? (
                    <EmptyState title="No cabs online right now" subtitle="You can still search for shared rides above." />
                ) : (
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <CabMap
                                markers={cabs
                                    .filter((c) => c.approximateLocation?.coordinates)
                                    .map((c) => ({
                                        coordinates: c.approximateLocation.coordinates,
                                        label: `${c.vehicleModel} (₹${c.fare}) — approx. area`,
                                        exact: false
                                    }))}
                            />
                            <p className="text-[11px] text-slate-400">
                                Approximate cab areas are shown for driver privacy until a booking is accepted.
                            </p>
                        </div>
                        <CabCarousel cabs={cabs} onBook={bookCab} />
                    </div>
                )}
            </section>
        </div>
    );
}
