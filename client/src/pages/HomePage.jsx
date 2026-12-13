import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { MapPin, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";
import { CabMap } from "../components/CabMap.jsx";
import { CabCarousel } from "../components/CabCarousel.jsx";
import { FeatureCarousel } from "../components/FeatureCarousel.jsx";
import { DateTimePicker } from "../components/DateTimePicker.jsx";
import { KNOWN_LOCATIONS, resolveLocationCoords } from "../utils/locations.js";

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
        maxRadiusKm: 30,
        studentsOnly: false
    });

    const [cabs, setCabs] = useState([]);
    const [loadingCabs, setLoadingCabs] = useState(true);
    const [cabError, setCabError] = useState("");
    const [bookingMsg, setBookingMsg] = useState("");
    const [vehicleTypeFilter, setVehicleTypeFilter] = useState("ALL");
    const [areaFilter, setAreaFilter] = useState("");

    const loadCabs = async (vType = vehicleTypeFilter, area = areaFilter) => {
        setLoadingCabs(true);
        setCabError("");
        try {
            const q = new URLSearchParams();
            if (vType && vType !== "ALL") q.set("vehicleType", vType);
            if (area.trim()) q.set("area", area.trim());
            const res = await apiFetch(`/api/drivers/cabs/online?${q.toString()}`);
            setCabs(res.data || []);
        } catch (err) {
            setCabError(err.message);
        } finally {
            setLoadingCabs(false);
        }
    };

    useEffect(() => {
        if (user) loadCabs();
    }, [user, vehicleTypeFilter]);

    const handleSearch = (e) => {
        e.preventDefault();
        const pickupCoords = resolveLocationCoords(search.pickup);
        const destCoords = resolveLocationCoords(search.destination);
        const params = new URLSearchParams({
            destination: search.destination,
            pickup: search.pickup,
            startsAt: search.startsAt.toISOString(),
            endsAt: search.endsAt.toISOString(),
            seatsNeeded: String(search.seatsNeeded),
            bagsNeeded: String(search.bagsNeeded),
            maxRadiusKm: String(search.maxRadiusKm),
            studentsOnly: String(search.studentsOnly)
        });
        if (pickupCoords) {
            params.set("pickupLng", String(pickupCoords[0]));
            params.set("pickupLat", String(pickupCoords[1]));
        }
        if (destCoords) {
            params.set("destLng", String(destCoords[0]));
            params.set("destLat", String(destCoords[1]));
        }
        navigate(`/search?${params.toString()}`);
    };

    const findNearMe = () => {
        if (!navigator.geolocation) {
            setCabError("Geolocation is not supported in your browser.");
            return;
        }
        setLoadingCabs(true);
        setCabError("");
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                try {
                    const maxDist = Number(search.maxRadiusKm) * 1000;
                    const res = await apiFetch(
                        `/api/drivers/cabs/nearby?lng=${pos.coords.longitude}&lat=${pos.coords.latitude}&maxDistance=${maxDist}`
                    );
                    setCabs(res.data || []);
                } catch (err) {
                    setCabError(err.message);
                } finally {
                    setLoadingCabs(false);
                }
            },
            () => {
                setLoadingCabs(false);
                setCabError("Location permission denied. Showing all online cabs.");
            },
            { timeout: 5000 }
        );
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
        <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-12">
                <section className="flex flex-col justify-between gap-3 lg:col-span-5">
                    <div className="relative flex-1 overflow-hidden rounded-3xl border border-slate-200/80 shadow-md">
                        <img
                            src="/images/hero-cab.jpg"
                            alt="CabPool city cab"
                            className="h-44 w-full object-cover lg:h-full lg:min-h-[250px]"
                        />
                        <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent p-4 text-white sm:p-5">
                            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">
                                <Sparkles className="h-3 w-3" />
                                Smart Cab Sharing
                            </span>
                            <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Where are you headed?</h1>
                            <p className="mt-0.5 text-xs text-slate-200">
                                Find matching shared rides or book a cab and repost free seats.
                            </p>
                        </div>
                    </div>
                    <FeatureCarousel />
                </section>

                <section className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7">
                    <form onSubmit={handleSearch} className="space-y-3">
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
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2">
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
                                        className="mt-1 w-20 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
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
                                        className="mt-1 w-20 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="radiusKm" className="block text-xs font-semibold text-slate-700">Radius</label>
                                    <select
                                        id="radiusKm"
                                        value={search.maxRadiusKm}
                                        onChange={(e) => setSearch({ ...search, maxRadiusKm: Number(e.target.value) })}
                                        className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
                                    >
                                        <option value={15}>15 km</option>
                                        <option value={20}>20 km</option>
                                        <option value={30}>30 km</option>
                                    </select>
                                </div>
                            </div>

                            {user?.isVerifiedStudent && (
                                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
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
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                            <Search className="h-4 w-4" />
                            Search Matching Rides
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[11px] font-semibold text-slate-400">Popular:</span>
                            {[
                                ["IIT Delhi", "IGI Airport T3"],
                                ["Hauz Khas", "IGI Airport T3"],
                                ["DTU Campus", "New Delhi Railway Station"],
                                ["Connaught Place", "Gurgaon CyberHub"]
                            ].map(([p, d]) => (
                                <button
                                    key={`${p}-${d}`}
                                    type="button"
                                    onClick={() => setSearch((s) => ({ ...s, pickup: p, destination: d }))}
                                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                                >
                                    {p} → {d}
                                </button>
                            ))}
                        </div>
                    </form>
                </section>
            </div>

            <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <h2 className="text-base font-bold text-slate-900">Online Cabs Nearby ({cabs.length})</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {["ALL", "HATCHBACK", "SEDAN", "SUV"].map((vt) => (
                            <button
                                key={vt}
                                type="button"
                                onClick={() => setVehicleTypeFilter(vt)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                    vehicleTypeFilter === vt
                                        ? "bg-indigo-600 text-white"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                            >
                                {vt}
                            </button>
                        ))}
                        <input
                            list="cab-areas"
                            placeholder="Filter area..."
                            value={areaFilter}
                            onChange={(e) => setAreaFilter(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && loadCabs(vehicleTypeFilter, areaFilter)}
                            className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
                        />
                        <datalist id="cab-areas">
                            {KNOWN_LOCATIONS.map((loc) => <option key={loc.name} value={loc.name} />)}
                        </datalist>
                        <button
                            type="button"
                            onClick={findNearMe}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                            Near Me
                        </button>
                        <button
                            type="button"
                            onClick={() => loadCabs(vehicleTypeFilter, areaFilter)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Refresh
                        </button>
                    </div>
                </div>

                {bookingMsg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{bookingMsg}</p>}
                {cabError && <ErrorState message={cabError} onRetry={loadCabs} />}

                {loadingCabs ? (
                    <LoadingState label="Finding online cabs..." />
                ) : cabs.length === 0 ? (
                    <EmptyState title="No cabs online right now" subtitle="You can still search for shared rides above." />
                ) : (
                    <div className="grid gap-4 lg:grid-cols-12">
                        <div className="space-y-1.5 lg:col-span-5">
                            <CabMap
                                height="250px"
                                markers={cabs
                                    .filter((c) => c.approximateLocation?.coordinates)
                                    .map((c) => ({
                                        coordinates: c.approximateLocation.coordinates,
                                        label: `${c.vehicleModel} (₹${c.fare}) — approx. area`,
                                        exact: false
                                    }))}
                            />
                            <p className="text-[11px] text-slate-400">
                                Approximate cab areas shown for driver privacy until a booking is accepted.
                            </p>
                        </div>
                        <div className="lg:col-span-7">
                            <CabCarousel cabs={cabs} onBook={bookCab} />
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
