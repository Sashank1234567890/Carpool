import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, CarFront, CheckCircle2, Gauge, MapPin, PlusCircle, Power, Route, Users } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { resolveLocationCoords } from "../utils/locations.js";
import { DateTimePicker } from "../components/DateTimePicker.jsx";
import { ImageUploader } from "../components/ImageUploader.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";
import { useAuth } from "../hooks/useAuth.jsx";

export function DriverPage() {
    const { user, refreshUser } = useAuth();
    const [verification, setVerification] = useState(null);
    const [trips, setTrips] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [msg, setMsg] = useState("");

    const [rideForm, setRideForm] = useState({
        pickupName: "IIT Delhi",
        destName: "IGI Airport T3",
        startsAt: new Date(Date.now() + 3600_000),
        endsAt: new Date(Date.now() + 7200_000),
        totalSeats: 4,
        luggageCapacity: 3,
        estimatedFare: 600,
        maxPickupDistance: 15,
        bookingMode: "APPROVAL",
        notes: ""
    });

    const [cabForm, setCabForm] = useState({
        vehicleNumber: "",
        vehicleModel: "",
        vehicleType: "SEDAN",
        totalSeats: 4,
        luggageCapacity: 2,
        fare: 500,
        rcDocumentKey: ""
    });

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const [vRes, tRes, bRes] = await Promise.all([
                apiFetch("/api/drivers/me"),
                apiFetch("/api/trips/mine"),
                apiFetch("/api/bookings/mine")
            ]);
            setVerification(vRes.data);
            setTrips(tRes.data || []);
            setBookings(bRes.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const publishRide = async (e) => {
        e.preventDefault();
        setError("");
        setMsg("");
        try {
            const pickupCoords = resolveLocationCoords(rideForm.pickupName) || [77.1925, 28.5450];
            const destCoords = resolveLocationCoords(rideForm.destName) || [77.0880, 28.5562];

            await apiFetch("/api/trips", {
                method: "POST",
                body: JSON.stringify({
                    pickup: { name: rideForm.pickupName, coordinates: pickupCoords },
                    destination: { name: rideForm.destName, coordinates: destCoords },
                    startsAt: rideForm.startsAt.toISOString(),
                    endsAt: rideForm.endsAt.toISOString(),
                    totalSeats: Number(rideForm.totalSeats),
                    luggageCapacity: Number(rideForm.luggageCapacity),
                    estimatedFare: Number(rideForm.estimatedFare),
                    maxPickupDistance: Number(rideForm.maxPickupDistance),
                    bookingMode: rideForm.bookingMode,
                    notes: rideForm.notes
                })
            });
            setMsg("Ride published! Riders within your detour radius can now request to join.");
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const cancelRide = async (tripId) => {
        setError("");
        setMsg("");
        try {
            await apiFetch(`/api/trips/${tripId}/cancel`, { method: "POST", body: JSON.stringify({}) });
            setMsg("Ride cancelled and all members/requesters have been notified.");
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const addVehicle = async (e) => {
        e.preventDefault();
        setError("");
        setMsg("");
        try {
            await apiFetch("/api/drivers/vehicles", {
                method: "POST",
                body: JSON.stringify({
                    ...cabForm,
                    totalSeats: Number(cabForm.totalSeats),
                    luggageCapacity: Number(cabForm.luggageCapacity),
                    fare: Number(cabForm.fare)
                })
            });
            setMsg("Vehicle submitted for admin approval.");
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const toggleOnline = async (cab) => {
        setError("");
        setMsg("");
        const nextOnline = !cab.isOnline;

        const sendUpdate = async (coords) => {
            try {
                await apiFetch(`/api/drivers/vehicles/${cab._id}`, {
                    method: "PATCH",
                    body: JSON.stringify({
                        isOnline: nextOnline,
                        ...(coords ? { lng: coords.longitude, lat: coords.latitude } : {})
                    })
                });
                setMsg(nextOnline ? "Cab is now online." : "Cab is offline and location cleared.");
                await load();
            } catch (err) {
                setError(err.message);
            }
        };

        if (nextOnline && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => sendUpdate(pos.coords),
                () => sendUpdate(null),
                { timeout: 5000 }
            );
        } else {
            await sendUpdate(null);
        }
    };

    const updateBooking = async (bookingId, status) => {
        setError("");
        try {
            await apiFetch(`/api/bookings/${bookingId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status })
            });
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <LoadingState label="Loading driver studio..." />;

    const profile = verification?.profile;
    const vehicles = verification?.vehicles || [];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900">
                        <Gauge className="h-5 w-5 text-indigo-600" />
                        Driver Studio
                    </h1>
                    <p className="text-xs text-slate-500">Publish your A → B route, choose how far you can detour, and manage riders.</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Licence: {profile?.verificationStatus || "APPROVED"}
                </span>
            </div>

            {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
            {error && <ErrorState message={error} onRetry={load} />}

            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Driver Onboarding Checklist</h2>
                <div className="grid gap-2.5 sm:grid-cols-4 text-xs">
                    {[
                        ["Profile Photo", user?.photoStatus || (user?.profilePhoto ? "PENDING" : "MISSING")],
                        ["Licence", profile?.verificationStatus || "MISSING"],
                        ["Vehicle Details", vehicles.length > 0 ? vehicles[0].verificationStatus : "MISSING"],
                        ["Car Photos", vehicles.some(v => v.photos?.length > 0) ? (vehicles[0].photoStatus || "PENDING") : "MISSING"]
                    ].map(([title, st]) => (
                        <div key={title} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                            <p className="font-semibold text-slate-700">{title}</p>
                            <p className={`mt-1 font-bold ${st === "APPROVED" ? "text-emerald-600" : st === "MISSING" || st === "REJECTED" ? "text-red-600" : "text-amber-600"}`}>{st}</p>
                        </div>
                    ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <ImageUploader
                        endpoint="/api/media/profile-photo"
                        label="Upload Driver Profile Photo"
                        onUploaded={() => { setMsg("Profile photo uploaded!"); refreshUser(); load(); }}
                    />
                    {vehicles[0] && (
                        <ImageUploader
                            endpoint={`/api/media/cab-photo/${vehicles[0]._id}`}
                            label={`Upload Photo for ${vehicles[0].vehicleModel}`}
                            onUploaded={() => { setMsg("Cab photo uploaded!"); load(); }}
                        />
                    )}
                </div>
            </section>

            <div className="grid gap-4 lg:grid-cols-12">
                <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
                    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <Route className="h-4 w-4 text-indigo-600" />
                        Publish a Ride (Point A → Point B)
                    </h2>
                    <form onSubmit={publishRide} className="mt-3.5 space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">From (Point A)</label>
                                <input required value={rideForm.pickupName} onChange={(e) => setRideForm({ ...rideForm, pickupName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">To (Point B)</label>
                                <input required value={rideForm.destName} onChange={(e) => setRideForm({ ...rideForm, destName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <DateTimePicker id="dStart" label="Departure" value={rideForm.startsAt} onChange={(d) => setRideForm({ ...rideForm, startsAt: d })} />
                            <DateTimePicker id="dEnd" label="Arrival" value={rideForm.endsAt} onChange={(d) => setRideForm({ ...rideForm, endsAt: d })} />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-700">Seats</label>
                                <input type="number" min={2} max={12} value={rideForm.totalSeats} onChange={(e) => setRideForm({ ...rideForm, totalSeats: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-700">Bags</label>
                                <input type="number" min={0} max={20} value={rideForm.luggageCapacity} onChange={(e) => setRideForm({ ...rideForm, luggageCapacity: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-700">Total Fare (₹)</label>
                                <input type="number" min={0} value={rideForm.estimatedFare} onChange={(e) => setRideForm({ ...rideForm, estimatedFare: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-700">Detour Max</label>
                                <select value={rideForm.maxPickupDistance} onChange={(e) => setRideForm({ ...rideForm, maxPickupDistance: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm">
                                    <option value={5}>5 km</option>
                                    <option value={10}>10 km</option>
                                    <option value={15}>15 km</option>
                                    <option value={20}>20 km</option>
                                    <option value={30}>30 km</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                            <select value={rideForm.bookingMode} onChange={(e) => setRideForm({ ...rideForm, bookingMode: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                                <option value="APPROVAL">Request Mode (Review riders)</option>
                                <option value="INSTANT">Instant Booking (Auto-confirm)</option>
                            </select>
                            <input placeholder="Notes (e.g. AC on, highway route)" value={rideForm.notes} onChange={(e) => setRideForm({ ...rideForm, notes: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                        </div>

                        <button type="submit" className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-violet-700">
                            Publish Ride
                        </button>
                    </form>
                </section>

                <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
                    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <Users className="h-4 w-4 text-indigo-600" />
                        My Published Rides ({trips.length})
                    </h2>
                    {trips.length === 0 ? (
                        <EmptyState title="No published rides yet" subtitle="Publish your A → B route on the left so co-travellers can request seats." />
                    ) : (
                        <div className="space-y-2.5">
                            {trips.map((t) => (
                                <div key={t._id} className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="flex items-center gap-1 text-sm font-bold text-slate-900">
                                                <span>{t.pickup?.name}</span>
                                                <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
                                                <span>{t.destination?.name}</span>
                                            </p>
                                            <p className="mt-0.5 text-xs text-slate-500">
                                                {formatIST(t.startsAt)} • {t.availableSeats}/{t.totalSeats} seats left • ₹{t.estimatedFare}
                                            </p>
                                        </div>
                                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 shadow-2xs">
                                            {t.status}
                                        </span>
                                    </div>

                                    <div className="mt-2.5 flex flex-wrap gap-2">
                                        <Link to={`/trips/${t._id}`} className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">
                                            Manage Requests &amp; Chat
                                        </Link>
                                        {["OPEN", "FULL"].includes(t.status) && (
                                            <button type="button" onClick={() => cancelRide(t._id)} className="rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
                                                Cancel Ride
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            <div className="grid gap-4 lg:grid-cols-12">
                {profile?.verificationStatus === "APPROVED" && (
                    <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
                        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                            <CarFront className="h-4 w-4 text-indigo-600" />
                            My Cabs ({vehicles.length})
                        </h2>

                        <div className="space-y-2">
                            {vehicles.map((cab) => (
                                <div key={cab._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3">
                                    <div>
                                        <p className="text-sm font-bold text-slate-900">{cab.vehicleModel} <span className="text-xs font-medium text-slate-500">({cab.vehicleNumber})</span></p>
                                        <p className="text-xs text-slate-500">{cab.verificationStatus} • ₹{cab.fare} • {cab.totalSeats} seats</p>
                                    </div>
                                    {cab.verificationStatus === "APPROVED" && (
                                        <button
                                            type="button"
                                            onClick={() => toggleOnline(cab)}
                                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${cab.isOnline ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-600 hover:bg-slate-700"}`}
                                        >
                                            <Power className="h-3.5 w-3.5" />
                                            {cab.isOnline ? "Online" : "Go Online"}
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>

                        <form onSubmit={addVehicle} className="space-y-2 border-t border-slate-100 pt-3">
                            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                                <PlusCircle className="h-3.5 w-3.5 text-indigo-600" />
                                Add Another Cab
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <input required placeholder="Vehicle Number" value={cabForm.vehicleNumber} onChange={(e) => setCabForm({ ...cabForm, vehicleNumber: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                                <input required placeholder="Model (e.g. Dzire)" value={cabForm.vehicleModel} onChange={(e) => setCabForm({ ...cabForm, vehicleModel: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                <select value={cabForm.vehicleType} onChange={(e) => setCabForm({ ...cabForm, vehicleType: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm">
                                    <option value="HATCHBACK">Hatchback</option>
                                    <option value="SEDAN">Sedan</option>
                                    <option value="SUV">SUV</option>
                                </select>
                                <input type="number" min={2} max={12} value={cabForm.totalSeats} onChange={(e) => setCabForm({ ...cabForm, totalSeats: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm" />
                                <input type="number" min={0} placeholder="Fare ₹" value={cabForm.fare} onChange={(e) => setCabForm({ ...cabForm, fare: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm" />
                            </div>
                            <input required placeholder="RC Document Key" value={cabForm.rcDocumentKey} onChange={(e) => setCabForm({ ...cabForm, rcDocumentKey: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                                Add Vehicle
                            </button>
                        </form>
                    </section>
                )}

                <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
                    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <MapPin className="h-4 w-4 text-indigo-600" />
                        Direct Cab Bookings ({bookings.length})
                    </h2>
                    {bookings.length === 0 ? (
                        <EmptyState title="No direct bookings yet" />
                    ) : (
                        <div className="space-y-2.5">
                            {bookings.map((b) => (
                                <div key={b._id} className="rounded-2xl border border-slate-200/70 p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-sm font-bold text-slate-900">{b.pickup?.name} → {b.drop?.name}</p>
                                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">{b.status}</span>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500">{formatIST(b.startsAt)} • ₹{b.estimatedFare}</p>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {b.status === "REQUESTED" && (
                                            <>
                                                <button type="button" onClick={() => updateBooking(b._id, "ACCEPTED")} className="rounded-xl bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">Accept</button>
                                                <button type="button" onClick={() => updateBooking(b._id, "REJECTED")} className="rounded-xl border border-slate-200 px-3 py-1 text-xs font-semibold">Reject</button>
                                            </>
                                        )}
                                        {b.status === "ACCEPTED" && (
                                            <>
                                                <button type="button" onClick={() => updateBooking(b._id, "ARRIVING")} className="rounded-xl bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">Mark Arriving</button>
                                                <button type="button" onClick={() => updateBooking(b._id, "CANCELLED")} className="rounded-xl border border-red-200 px-3 py-1 text-xs font-semibold text-red-600">Cancel</button>
                                            </>
                                        )}
                                        {b.status === "ARRIVING" && (
                                            <button type="button" onClick={() => updateBooking(b._id, "ONGOING")} className="rounded-xl bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">Start Ride</button>
                                        )}
                                        {b.status === "ONGOING" && (
                                            <button type="button" onClick={() => updateBooking(b._id, "COMPLETED")} className="rounded-xl bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">Complete</button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
