import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Car, Clock, Share2, ShieldCheck, Star } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { formatIST } from "../utils/time.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";

export function MyTripsPage() {
    const { user } = useAuth();
    const [trips, setTrips] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [msg, setMsg] = useState("");

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const [tRes, bRes] = await Promise.all([
                apiFetch("/api/trips/mine"),
                apiFetch("/api/bookings/mine")
            ]);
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

    const cancelBooking = async (bookingId) => {
        try {
            await apiFetch(`/api/bookings/${bookingId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: "CANCELLED" })
            });
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const shareBooking = async (bookingId, studentsOnly) => {
        setError("");
        setMsg("");
        try {
            await apiFetch(`/api/bookings/${bookingId}/share`, {
                method: "POST",
                body: JSON.stringify({ studentsOnly })
            });
            setMsg(studentsOnly ? "Booking shared with verified college students!" : "Booking shared as a public trip!");
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const rateDriver = async (booking) => {
        const ratingStr = window.prompt("Rate your driver from 1 to 5 stars:", "5");
        const rating = Number(ratingStr);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) return;
        const comment = window.prompt("Optional review comment:", "Smooth and punctual ride!") || "";
        setError("");
        setMsg("");
        try {
            await apiFetch("/api/ratings", {
                method: "POST",
                body: JSON.stringify({
                    bookingId: booking._id,
                    reviewedUserId: booking.driverId,
                    rating,
                    comment
                })
            });
            setMsg("Thank you! Your driver rating has been saved.");
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <LoadingState label="Loading your trips and bookings..." />;
    if (error) return <ErrorState message={error} onRetry={load} />;

    return (
        <div className="space-y-6">
            {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</p>}
            <section className="space-y-3">
                <h1 className="text-lg font-bold text-slate-900">My Shared Trips</h1>
                {trips.length === 0 ? (
                    <EmptyState title="No shared trips yet" subtitle="Book a cab or join a shared ride from Home." />
                ) : (
                    <div className="space-y-2.5">
                        {trips.map((t) => (
                            <Link
                                key={t._id}
                                to={`/trips/${t._id}`}
                                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300"
                            >
                                <div className="flex items-center justify-between">
                                    <p className="font-semibold text-slate-900">{t.pickup?.name} → {t.destination?.name}</p>
                                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{t.status}</span>
                                </div>
                                <p className="mt-1 text-xs text-slate-500">{formatIST(t.startsAt)} • ₹{t.estimatedFare}</p>
                            </Link>
                        ))}
                    </div>
                )}
            </section>

            <section className="space-y-3">
                <h2 className="text-base font-bold text-slate-900">My Cab Bookings</h2>
                {bookings.length === 0 ? (
                    <EmptyState title="No cab bookings yet" />
                ) : (
                    <div className="space-y-2.5">
                        {bookings.map((b) => (
                            <div key={b._id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <p className="font-semibold text-slate-900">{b.pickup?.name} → {b.drop?.name}</p>
                                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">{b.status}</span>
                                </div>
                                <p className="mt-1 text-xs text-slate-500">{formatIST(b.startsAt)} • ₹{b.estimatedFare}</p>
                                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                                    {b.tripId && (
                                        <Link to={`/trips/${b.tripId}`} className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
                                            <ArrowRight className="h-3.5 w-3.5" />
                                            View Shared Trip
                                        </Link>
                                    )}
                                    {!b.tripId && ["ACCEPTED", "ARRIVING"].includes(b.status) && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => shareBooking(b._id, false)}
                                                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                                            >
                                                <Share2 className="h-3.5 w-3.5" />
                                                Repost as Shared Ride
                                            </button>
                                            {user?.isVerifiedStudent && (
                                                <button
                                                    type="button"
                                                    onClick={() => shareBooking(b._id, true)}
                                                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                                >
                                                    <ShieldCheck className="h-3.5 w-3.5" />
                                                    Repost (Students Only)
                                                </button>
                                            )}
                                        </>
                                    )}
                                    {["REQUESTED", "ACCEPTED", "ARRIVING"].includes(b.status) && (
                                        <button
                                            type="button"
                                            onClick={() => cancelBooking(b._id)}
                                            className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                                        >
                                            Cancel Booking
                                        </button>
                                    )}
                                    {b.status === "COMPLETED" && (
                                        <button
                                            type="button"
                                            onClick={() => rateDriver(b)}
                                            className="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                                        >
                                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                                            Rate Driver
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
