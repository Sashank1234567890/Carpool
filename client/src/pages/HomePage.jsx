import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { toLocalDateTimeInput } from "../utils/time.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";
import { CabMap } from "../components/CabMap.jsx";

export function HomePage() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [search, setSearch] = useState({
        destination: "",
        pickup: "",
        startsAt: toLocalDateTimeInput(new Date(Date.now() + 3600_000)),
        endsAt: toLocalDateTimeInput(new Date(Date.now() + 7200_000)),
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
            startsAt: new Date(search.startsAt).toISOString(),
            endsAt: new Date(search.endsAt).toISOString(),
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
                    startsAt: new Date(search.startsAt).toISOString(),
                    endsAt: new Date(search.endsAt).toISOString(),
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
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h1 className="text-lg font-bold text-slate-900">Find a Shared Ride</h1>
                <p className="text-xs text-slate-500">Match with co-travellers or book an available cab.</p>

                <form onSubmit={handleSearch} className="mt-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="pickup" className="block text-xs font-medium text-slate-700">Pickup Area</label>
                            <input
                                id="pickup"
                                placeholder="e.g. Campus Gate 1"
                                value={search.pickup}
                                onChange={(e) => setSearch({ ...search, pickup: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </div>
                        <div>
                            <label htmlFor="destination" className="block text-xs font-medium text-slate-700">Destination</label>
                            <input
                                id="destination"
                                required
                                placeholder="e.g. IGI Airport"
                                value={search.destination}
                                onChange={(e) => setSearch({ ...search, destination: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="startsAt" className="block text-xs font-medium text-slate-700">Earliest Departure (IST)</label>
                            <input
                                id="startsAt"
                                type="datetime-local"
                                required
                                value={search.startsAt}
                                onChange={(e) => setSearch({ ...search, startsAt: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </div>
                        <div>
                            <label htmlFor="endsAt" className="block text-xs font-medium text-slate-700">Latest Departure (IST)</label>
                            <input
                                id="endsAt"
                                type="datetime-local"
                                required
                                value={search.endsAt}
                                onChange={(e) => setSearch({ ...search, endsAt: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </div>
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
                                className="mt-1 w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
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
                                className="mt-1 w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                            />
                        </div>
                        {user?.isVerifiedStudent && (
                            <label className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={search.studentsOnly}
                                    onChange={(e) => setSearch({ ...search, studentsOnly: e.target.checked })}
                                />
                                Verified students only
                            </label>
                        )}
                    </div>

                    <button
                        type="submit"
                        className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                    >
                        Search Shared Rides
                    </button>
                </form>
            </section>

            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">Online Cabs Available to Book</h2>
                    <button type="button" onClick={loadCabs} className="text-xs font-medium text-indigo-600 hover:underline">
                        Refresh
                    </button>
                </div>

                {bookingMsg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{bookingMsg}</p>}
                {cabError && <ErrorState message={cabError} onRetry={loadCabs} />}

                {loadingCabs ? (
                    <LoadingState label="Finding online cabs..." />
                ) : cabs.length === 0 ? (
                    <EmptyState title="No cabs online right now" subtitle="You can still search for shared trips above." />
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
                        <div className="grid gap-3 sm:grid-cols-2">
                        {cabs.map((cab) => (
                            <div key={cab.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="font-semibold text-slate-900">{cab.vehicleModel}</p>
                                        <p className="text-xs text-slate-500">{cab.vehicleType} • {cab.totalSeats} seats • {cab.luggageCapacity} bags</p>
                                    </div>
                                    <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-sm font-bold text-indigo-700">
                                        ₹{cab.fare}
                                    </span>
                                </div>
                                <div className="mt-3 flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => bookCab(cab, false)}
                                        className="flex-1 rounded-lg border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        Book Private
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => bookCab(cab, true)}
                                        className="flex-1 rounded-lg bg-indigo-600 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                                    >
                                        Book Shareable
                                    </button>
                                </div>
                            </div>
                        ))}
                        </div>
                    </>
                )}
            </section>
        </div>
    );
}
