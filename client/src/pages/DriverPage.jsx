import { useEffect, useState } from "react";
import { CarFront, CheckCircle2, Gauge, MapPin, PlusCircle, Power } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";

export function DriverPage() {
    const [verification, setVerification] = useState(null);
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [msg, setMsg] = useState("");

    const [licence, setLicence] = useState({
        licenseNumber: "",
        licenseDocumentKey: "",
        licenseExpiryDate: ""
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
            const [vRes, bRes] = await Promise.all([
                apiFetch("/api/drivers/me"),
                apiFetch("/api/bookings/mine")
            ]);
            setVerification(vRes.data);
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

    const applyDriver = async (e) => {
        e.preventDefault();
        setError("");
        setMsg("");
        try {
            await apiFetch("/api/drivers/apply", {
                method: "POST",
                body: JSON.stringify(licence)
            });
            setMsg("Driver licence submitted for admin approval.");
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

    if (loading) return <LoadingState label="Loading driver dashboard..." />;

    const profile = verification?.profile;
    const vehicles = verification?.vehicles || [];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900">
                    <Gauge className="h-5 w-5 text-indigo-600" />
                    Driver Console
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Licence: {profile?.verificationStatus || "NOT SUBMITTED"}
                </span>
            </div>

            {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{msg}</p>}
            {error && <ErrorState message={error} onRetry={load} />}

            {(!profile || ["REJECTED", "RESUBMISSION_REQUIRED"].includes(profile.verificationStatus)) && (
                <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <h2 className="text-sm font-bold text-slate-900">Submit Driver Licence</h2>
                    <form onSubmit={applyDriver} className="mt-3 grid gap-3 sm:grid-cols-3">
                        <input required placeholder="Licence Number" value={licence.licenseNumber} onChange={(e) => setLicence({ ...licence, licenseNumber: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                        <input required placeholder="Licence Doc Key" value={licence.licenseDocumentKey} onChange={(e) => setLicence({ ...licence, licenseDocumentKey: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                        <input type="date" required value={licence.licenseExpiryDate} onChange={(e) => setLicence({ ...licence, licenseExpiryDate: e.target.value })} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                        <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white sm:col-span-3 sm:w-fit">
                            Submit Licence
                        </button>
                    </form>
                </section>
            )}

            <div className="grid gap-4 lg:grid-cols-12">
                {profile?.verificationStatus === "APPROVED" && (
                    <section className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
                        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                            <CarFront className="h-4 w-4 text-indigo-600" />
                            My Cabs ({vehicles.length})
                        </h2>

                        <div className="space-y-2.5">
                            {vehicles.map((cab) => (
                                <div key={cab._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                                    <div>
                                        <p className="font-bold text-slate-900">{cab.vehicleModel} <span className="text-xs font-medium text-slate-500">({cab.vehicleNumber})</span></p>
                                        <p className="text-xs text-slate-500">{cab.verificationStatus} • ₹{cab.fare} • {cab.totalSeats} seats</p>
                                    </div>
                                    {cab.verificationStatus === "APPROVED" && (
                                        <button
                                            type="button"
                                            onClick={() => toggleOnline(cab)}
                                            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-2xs ${cab.isOnline ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-600 hover:bg-slate-700"}`}
                                        >
                                            <Power className="h-3.5 w-3.5" />
                                            {cab.isOnline ? "Online" : "Go Online"}
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>

                        <form onSubmit={addVehicle} className="space-y-2.5 border-t border-slate-100 pt-4">
                            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                                <PlusCircle className="h-3.5 w-3.5 text-indigo-600" />
                                Add New Cab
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
                        Incoming &amp; Active Bookings
                    </h2>
                    {bookings.length === 0 ? (
                        <EmptyState title="No bookings yet" subtitle="Go online with an approved cab to receive ride requests." />
                    ) : (
                        <div className="space-y-2.5">
                            {bookings.map((b) => (
                                <div key={b._id} className="rounded-2xl border border-slate-200/70 p-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-sm font-bold text-slate-900">{b.pickup?.name} → {b.drop?.name}</p>
                                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">{b.status}</span>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500">{formatIST(b.startsAt)} • ₹{b.estimatedFare}</p>
                                    <div className="mt-2.5 flex flex-wrap gap-2">
                                        {b.status === "REQUESTED" && (
                                            <>
                                                <button type="button" onClick={() => updateBooking(b._id, "ACCEPTED")} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Accept</button>
                                                <button type="button" onClick={() => updateBooking(b._id, "REJECTED")} className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700">Reject</button>
                                            </>
                                        )}
                                        {b.status === "ACCEPTED" && (
                                            <button type="button" onClick={() => updateBooking(b._id, "ARRIVING")} className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">Mark Arriving</button>
                                        )}
                                        {b.status === "ARRIVING" && (
                                            <button type="button" onClick={() => updateBooking(b._id, "ONGOING")} className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">Start Ride</button>
                                        )}
                                        {b.status === "ONGOING" && (
                                            <button type="button" onClick={() => updateBooking(b._id, "COMPLETED")} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Complete Ride</button>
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
