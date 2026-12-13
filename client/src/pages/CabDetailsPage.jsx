import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Briefcase, CarFront, CheckCircle2, MapPin, ShieldCheck, Star, Users } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { CabMap } from "../components/CabMap.jsx";
import { DateTimePicker } from "../components/DateTimePicker.jsx";
import { ErrorState, LoadingState } from "../components/StateViews.jsx";
import { formatIST } from "../utils/time.js";

export function CabDetailsPage() {
    const { cabId } = useParams();
    const { user } = useAuth();
    const navigate = useNavigate();

    const [details, setDetails] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const [form, setForm] = useState({
        pickupName: "",
        dropName: "",
        startsAt: new Date(Date.now() + 3600_000),
        endsAt: new Date(Date.now() + 7200_000),
        seatsRequested: 1,
        luggageRequested: 0,
        isShareable: true,
        studentsOnly: false
    });

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiFetch(`/api/drivers/cabs/${cabId}`);
            setDetails(res.data);
            setForm((f) => ({
                ...f,
                pickupName: res.data?.cab?.areaName || "Pickup Area"
            }));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [cabId]);

    const handleBook = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            await apiFetch("/api/bookings", {
                method: "POST",
                body: JSON.stringify({
                    cabId,
                    pickup: {
                        name: form.pickupName,
                        coordinates: details?.cab?.approximateLocation?.coordinates || [77.13, 28.81]
                    },
                    drop: { name: form.dropName, coordinates: [77.08, 28.55] },
                    startsAt: form.startsAt.toISOString(),
                    endsAt: form.endsAt.toISOString(),
                    isShareable: form.isShareable,
                    studentsOnly: form.isShareable && form.studentsOnly,
                    seatsRequested: Number(form.seatsRequested),
                    luggageRequested: Number(form.luggageRequested)
                })
            });
            navigate("/my-trips");
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    if (loading) return <LoadingState label="Loading cab & driver details..." />;
    if (error && !details) return <ErrorState message={error} onRetry={load} />;
    if (!details) return null;

    const { cab, driver, reviews } = details;
    const fallbackImg = cab.vehicleType === "SUV" ? "/images/cab-suv.jpg" : "/images/cab-sedan.jpg";
    const imgSrc = cab.photos?.[0]?.url || fallbackImg;
    const splitEstimate = Math.ceil(cab.fare / Math.max(1, cab.totalSeats));

    return (
        <div className="space-y-4">
            <button
                type="button"
                onClick={() => navigate(-1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
            </button>

            <div className="grid gap-4 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                    <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
                        <div className="relative h-48 w-full bg-slate-100 sm:h-60">
                            <img src={imgSrc} loading="lazy" alt={cab.vehicleModel} className="h-full w-full object-cover" />
                            <span className="absolute left-3 top-3 rounded-xl bg-white/90 px-2.5 py-1 text-xs font-bold text-slate-800 backdrop-blur">
                                {cab.vehicleType}{cab.color ? ` • ${cab.color}` : ""}{cab.vehicleNumber ? ` • ${cab.vehicleNumber}` : ""}
                            </span>
                            <span className="absolute right-3 top-3 rounded-xl bg-slate-900/85 px-3 py-1 text-sm font-extrabold text-white backdrop-blur">
                                ₹{cab.fare}
                            </span>
                        </div>

                        <div className="p-5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <h1 className="text-xl font-extrabold text-slate-900">{cab.vehicleModel}</h1>
                                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                        <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                                        {cab.areaName}
                                    </p>
                                </div>
                                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${cab.isOnline ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                                    {cab.isOnline ? "Online & Available" : "Offline"}
                                </span>
                            </div>

                            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center text-xs">
                                <div>
                                    <p className="text-slate-500">Total Seats</p>
                                    <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-slate-900">
                                        <Users className="h-3.5 w-3.5 text-indigo-500" />
                                        {cab.totalSeats}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500">Luggage</p>
                                    <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-slate-900">
                                        <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                                        {cab.luggageCapacity} bags
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500">Full-cab split</p>
                                    <p className="mt-0.5 font-bold text-indigo-700">~₹{splitEstimate}/seat</p>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                {driver.avatarUrl ? (
                                    <img src={driver.avatarUrl} loading="lazy" alt={driver.name} className="h-11 w-11 rounded-2xl object-cover" />
                                ) : (
                                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-extrabold text-white">
                                        {(driver.name || "D").slice(0, 2).toUpperCase()}
                                    </span>
                                )}
                                <div>
                                    <p className="flex items-center gap-1.5 font-bold text-slate-900">
                                        {driver.name}
                                        {driver.photoVerified && (
                                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                                <CheckCircle2 className="h-3 w-3" />
                                                Photo verified
                                            </span>
                                        )}
                                    </p>
                                    <p className="text-xs text-slate-500">Verified Driver</p>
                                </div>
                            </div>

                            <div className="rounded-2xl bg-amber-50 px-3 py-1.5 text-right">
                                <p className="inline-flex items-center gap-1 text-sm font-extrabold text-amber-700">
                                    <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                                    {driver.ratingCount > 0 ? driver.ratingAverage.toFixed(1) : "New"}
                                </p>
                                <p className="text-[11px] text-amber-700/80">{driver.ratingCount} reviews</p>
                            </div>
                        </div>

                        {reviews.length > 0 && (
                            <div className="space-y-2 border-t border-slate-100 pt-3">
                                <p className="text-xs font-bold text-slate-700">Recent Rider Reviews</p>
                                {reviews.map((r) => (
                                    <div key={r._id} className="rounded-2xl bg-slate-50 p-3 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-slate-800">{r.reviewerId?.name || "Rider"}</span>
                                            <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                                                <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                                {r.rating}
                                            </span>
                                        </div>
                                        {r.comment && <p className="mt-1 text-slate-600">{r.comment}</p>}
                                        <p className="mt-1 text-[10px] text-slate-400">{formatIST(r.createdAt)}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {cab.approximateLocation?.coordinates && (
                        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-2">
                            <p className="text-xs font-bold text-slate-700">Approximate Pickup Area</p>
                            <CabMap
                                height="200px"
                                center={cab.approximateLocation.coordinates}
                                markers={[{ coordinates: cab.approximateLocation.coordinates, label: `${cab.vehicleModel} — ${cab.areaName}`, exact: false }]}
                            />
                        </section>
                    )}
                </div>

                <section className="h-fit rounded-3xl border border-slate-200/80 bg-white p-5 shadow-md lg:col-span-5">
                    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <CarFront className="h-4 w-4 text-indigo-600" />
                        Book This Cab
                    </h2>
                    {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-2.5 text-xs font-medium text-red-700">{error}</p>}

                    <form onSubmit={handleBook} className="mt-4 space-y-3.5">
                        <div>
                            <label htmlFor="bPickup" className="block text-xs font-semibold text-slate-700">Pickup Point</label>
                            <input id="bPickup" required value={form.pickupName} onChange={(e) => setForm({ ...form, pickupName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none" />
                        </div>
                        <div>
                            <label htmlFor="bDrop" className="block text-xs font-semibold text-slate-700">Drop Destination</label>
                            <input id="bDrop" required placeholder="e.g. IGI Airport T3" value={form.dropName} onChange={(e) => setForm({ ...form, dropName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none" />
                        </div>

                        <DateTimePicker id="bStart" label="Pickup Time" value={form.startsAt} onChange={(d) => setForm({ ...form, startsAt: d })} />
                        <DateTimePicker id="bEnd" label="Estimated Arrival" value={form.endsAt} onChange={(d) => setForm({ ...form, endsAt: d })} />

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="bSeats" className="block text-xs font-semibold text-slate-700">Seats Needed</label>
                                <input id="bSeats" type="number" min={1} max={cab.totalSeats} value={form.seatsRequested} onChange={(e) => setForm({ ...form, seatsRequested: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                            </div>
                            <div>
                                <label htmlFor="bBags" className="block text-xs font-semibold text-slate-700">Bags</label>
                                <input id="bBags" type="number" min={0} max={cab.luggageCapacity} value={form.luggageRequested} onChange={(e) => setForm({ ...form, luggageRequested: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                            </div>
                        </div>

                        <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-xs">
                            <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                                <input type="checkbox" checked={form.isShareable} onChange={(e) => setForm({ ...form, isShareable: e.target.checked })} className="accent-indigo-600" />
                                Make ride shareable so others can split the ₹{cab.fare} fare
                            </label>
                            {form.isShareable && user?.isVerifiedStudent && (
                                <label className="flex cursor-pointer items-center gap-2 font-semibold text-emerald-800">
                                    <input type="checkbox" checked={form.studentsOnly} onChange={(e) => setForm({ ...form, studentsOnly: e.target.checked })} className="accent-emerald-600" />
                                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                                    Restrict shared seats to verified students
                                </label>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={busy || !cab.isOnline}
                            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50"
                        >
                            {busy ? "Requesting..." : `Request Booking (₹${cab.fare})`}
                        </button>
                    </form>
                </section>
            </div>
        </div>
    );
}
