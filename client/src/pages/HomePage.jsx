import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { MapPin, RefreshCw, Search, ShieldCheck } from "lucide-react";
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
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center gap-2">
                    <Search className="h-5 w-5 text-indigo-600" />
                    <h1 className="text-lg font-bold text-slate-900">Find a Shared Ride</h1>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                    Match with co-travellers or book an available cab and repost it to share fares.
                </p>

                <form onSubmit={handleSearch} className="mt-4 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="pickup" className="flex items-center gap-1 text-xs font-medium text-slate-700">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                Pickup Area
                            </label>
                            <input
                                id="pickup"
                                placeholder="e.g. Campus Gate 1"
                                value={search.pickup}
                                onChange={(e) => setSearch({ ...search, pickup: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                            />
                        </div>
                        <div>
                            <label htmlFor="destination" className="flex items-center gap-1 text-xs font-medium text-slate-700">
                                <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                                Destination
                            </label>
                            <input
                                id="destination"
                                required
                                placeholder="e.g. IGI Airport"
                                value={search.destination}
                                onChange={(e) => setSearch({ ...search, destination: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                            />
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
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

                    <div className="flex flex-wrap items-center gap-4">
                        <div>
                            <label htmlFor="seatsNeeded" className="block text-xs font-medium text-slate-700">Seats</label>
                            <input
                                id="seatsNeeded"
                                type="number"
                                min={1}
                                max={6}
                                value={search.seatsNeeded}
                                onChange={(e) => setSearch({ ...search, seatsNeeded: Number(e.target.value) })}
                                className="mt-1 w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                        </div>
                        <div>
                            <label htmlFor="bagsNeeded" className="block text-xs font-medium text-slate-700">Bags</label>
                            <input
                                id="bagsNeeded"
                                type="number"
                                min={0}
                                max={10}
                                value={search.bagsNeeded}
                                onChange={(e) => setSearch({ ...search, bagsNeeded: Number(e.target.value) })}
                                className="mt-1 w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                        </div>
                        {user?.isVerifiedStudent && (
                            <label className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                                <input
                                    type="checkbox"
                                    checked={search.studentsOnly}
                                    onChange={(e) => setSearch({ ...search, studentsOnly: e.target.checked })}
                                />
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Verified students only
                            </label>
                        )}
                    </div>

                    <button
                        type="submit"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <Search className="h-4 w-4" />
                        Search Shared Rides
                    </button>
                </form>
            </section>

            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">Online Cabs Available to Book</h2>
                    <button
                        type="button"
                        onClick={loadCabs}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh
                    </button>
                </div>

                {bookingMsg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{bookingMsg}</p>}
                {cabError && <ErrorState message={cabError} onRetry={loadCabs} />}

                {loadingCabs ? (
                    <LoadingState label="Finding online cabs..." />
                ) : cabs.length === 0 ? (
                    <EmptyState title="No cabs online right now" subtitle="You can still search for shared rides above." />
                ) : (
                    <>
                        <CabMap
                            markers={cabs
                                .filter((c) => c.approximateLocation?.coordinates)
                                .map((c) => ({
                                    coordinates: c.approximateLocation.coordinates,
                                    label: `${c.vehicleModel} (₹${c.fare}) — approx. area`,
                                    exact: false
                                }))}
                        />
                        <CabCarousel cabs={cabs} onBook={bookCab} />
                    </>
                )}
            </section>
        </div>
    );
}
