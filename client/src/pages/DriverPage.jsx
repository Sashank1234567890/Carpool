import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { ErrorState, LoadingState } from "../components/StateViews.jsx";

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
        <div className="space-y-6">
            <h1 className="text-lg font-bold text-slate-900">Driver Dashboard</h1>
            {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</p>}
            {error && <ErrorState message={error} onRetry={load} />}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">Driver Licence Verification</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {profile?.verificationStatus || "NOT SUBMITTED"}
                    </span>
                </div>

                {(!profile || ["REJECTED", "RESUBMISSION_REQUIRED"].includes(profile.verificationStatus)) && (
                    <form onSubmit={applyDriver} className="mt-3 space-y-2.5">
                        <input
                            required
                            placeholder="Licence Number (e.g. DL01 20220012345)"
                            value={licence.licenseNumber}
                            onChange={(e) => setLicence({ ...licence, licenseNumber: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                            required
                            placeholder="Licence Document Key / URL"
                            value={licence.licenseDocumentKey}
                            onChange={(e) => setLicence({ ...licence, licenseDocumentKey: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                            type="date"
                            required
                            value={licence.licenseExpiryDate}
                            onChange={(e) => setLicence({ ...licence, licenseExpiryDate: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                            Submit Licence
                        </button>
                    </form>
                )}
            </section>

            {profile?.verificationStatus === "APPROVED" && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
                    <h2 className="text-sm font-bold text-slate-900">My Cabs</h2>
                    {vehicles.map((cab) => (
                        <div key={cab._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                            <div>
                                <p className="font-semibold text-slate-900">{cab.vehicleModel} ({cab.vehicleNumber})</p>
                                <p className="text-xs text-slate-500">{cab.verificationStatus} • ₹{cab.fare} • {cab.totalSeats} seats</p>
                            </div>
                            {cab.verificationStatus === "APPROVED" && (
                                <button
                                    type="button"
                                    onClick={() => toggleOnline(cab)}
                                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${cab.isOnline ? "bg-emerald-600" : "bg-slate-600"}`}
                                >
                                    {cab.isOnline ? "Online (Go Offline)" : "Offline (Go Online)"}
                                </button>
                            )}
                        </div>
                    ))}

                    <form onSubmit={addVehicle} className="space-y-2 border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold text-slate-700">Add New Cab</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <input required placeholder="Vehicle Number" value={cabForm.vehicleNumber} onChange={(e) => setCabForm({ ...cabForm, vehicleNumber: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            <input required placeholder="Model (e.g. Dzire)" value={cabForm.vehicleModel} onChange={(e) => setCabForm({ ...cabForm, vehicleModel: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <select value={cabForm.vehicleType} onChange={(e) => setCabForm({ ...cabForm, vehicleType: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-2 text-sm">
                                <option value="HATCHBACK">Hatchback</option>
                                <option value="SEDAN">Sedan</option>
                                <option value="SUV">SUV</option>
                            </select>
                            <input type="number" min={2} max={12} value={cabForm.totalSeats} onChange={(e) => setCabForm({ ...cabForm, totalSeats: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-2 text-sm" />
                            <input type="number" min={0} placeholder="Fare ₹" value={cabForm.fare} onChange={(e) => setCabForm({ ...cabForm, fare: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-2 text-sm" />
                        </div>
                        <input required placeholder="RC Document Key" value={cabForm.rcDocumentKey} onChange={(e) => setCabForm({ ...cabForm, rcDocumentKey: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                        <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                            Add Vehicle
                        </button>
                    </form>
                </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900">Incoming & Active Bookings</h2>
                {bookings.length === 0 ? (
                    <p className="text-xs text-slate-500">No bookings yet.</p>
                ) : (
                    bookings.map((b) => (
                        <div key={b._id} className="rounded-xl border border-slate-100 p-3">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-semibold">{b.pickup?.name} → {b.drop?.name}</p>
                                <span className="text-xs font-semibold text-indigo-700">{b.status}</span>
                            </div>
                            <p className="text-xs text-slate-500">{formatIST(b.startsAt)} • ₹{b.estimatedFare}</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {b.status === "REQUESTED" && (
                                    <>
                                        <button type="button" onClick={() => updateBooking(b._id, "ACCEPTED")} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">Accept</button>
                                        <button type="button" onClick={() => updateBooking(b._id, "REJECTED")} className="rounded border px-2.5 py-1 text-xs">Reject</button>
                                    </>
                                )}
                                {b.status === "ACCEPTED" && (
                                    <button type="button" onClick={() => updateBooking(b._id, "ARRIVING")} className="rounded bg-indigo-600 px-2.5 py-1 text-xs text-white">Mark Arriving</button>
                                )}
                                {b.status === "ARRIVING" && (
                                    <button type="button" onClick={() => updateBooking(b._id, "ONGOING")} className="rounded bg-indigo-600 px-2.5 py-1 text-xs text-white">Start Ride</button>
                                )}
                                {b.status === "ONGOING" && (
                                    <button type="button" onClick={() => updateBooking(b._id, "COMPLETED")} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">Complete Ride</button>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </section>
        </div>
    );
}
