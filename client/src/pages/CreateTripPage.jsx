import { useState } from "react";
import { useNavigate } from "react-router";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { toLocalDateTimeInput } from "../utils/time.js";

export function CreateTripPage() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [form, setForm] = useState({
        pickupName: "",
        destName: "",
        startsAt: toLocalDateTimeInput(new Date(Date.now() + 3600_000)),
        endsAt: toLocalDateTimeInput(new Date(Date.now() + 7200_000)),
        totalSeats: 4,
        luggageCapacity: 2,
        estimatedFare: 500,
        sameGenderOnly: false,
        studentsOnly: false,
        notes: ""
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            const res = await apiFetch("/api/trips", {
                method: "POST",
                body: JSON.stringify({
                    pickup: { name: form.pickupName, coordinates: [77.13, 28.81] },
                    destination: { name: form.destName, coordinates: [77.08, 28.55] },
                    startsAt: new Date(form.startsAt).toISOString(),
                    endsAt: new Date(form.endsAt).toISOString(),
                    totalSeats: Number(form.totalSeats),
                    luggageCapacity: Number(form.luggageCapacity),
                    estimatedFare: Number(form.estimatedFare),
                    sameGenderOnly: form.sameGenderOnly,
                    studentsOnly: form.studentsOnly,
                    notes: form.notes
                })
            });
            navigate(`/trips/${res.data._id}`);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">Post a Shared Trip</h1>
            {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                <div>
                    <label htmlFor="pickupName" className="block text-xs font-medium text-slate-700">Pickup Area</label>
                    <input id="pickupName" required value={form.pickupName} onChange={(e) => setForm({ ...form, pickupName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                    <label htmlFor="destName" className="block text-xs font-medium text-slate-700">Destination</label>
                    <input id="destName" required value={form.destName} onChange={(e) => setForm({ ...form, destName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label htmlFor="tStart" className="block text-xs font-medium text-slate-700">Start Time (IST)</label>
                        <input id="tStart" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                        <label htmlFor="tEnd" className="block text-xs font-medium text-slate-700">End Time (IST)</label>
                        <input id="tEnd" type="datetime-local" required value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                    <div>
                        <label htmlFor="totalSeats" className="block text-xs font-medium text-slate-700">Total Seats</label>
                        <input id="totalSeats" type="number" min={2} max={12} required value={form.totalSeats} onChange={(e) => setForm({ ...form, totalSeats: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" />
                    </div>
                    <div>
                        <label htmlFor="luggage" className="block text-xs font-medium text-slate-700">Bags</label>
                        <input id="luggage" type="number" min={0} max={20} required value={form.luggageCapacity} onChange={(e) => setForm({ ...form, luggageCapacity: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" />
                    </div>
                    <div>
                        <label htmlFor="fare" className="block text-xs font-medium text-slate-700">Est. Fare (₹)</label>
                        <input id="fare" type="number" min={0} required value={form.estimatedFare} onChange={(e) => setForm({ ...form, estimatedFare: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" />
                    </div>
                </div>
                <div className="flex flex-wrap gap-4 pt-1 text-xs">
                    <label className="flex items-center gap-2">
                        <input type="checkbox" checked={form.sameGenderOnly} onChange={(e) => setForm({ ...form, sameGenderOnly: e.target.checked })} />
                        Same gender only
                    </label>
                    {user?.isVerifiedStudent && (
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={form.studentsOnly} onChange={(e) => setForm({ ...form, studentsOnly: e.target.checked })} />
                            Verified students only
                        </label>
                    )}
                </div>
                <div>
                    <label htmlFor="notes" className="block text-xs font-medium text-slate-700">Notes</label>
                    <textarea id="notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <button type="submit" disabled={busy} className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                    {busy ? "Creating..." : "Create Trip"}
                </button>
            </form>
        </div>
    );
}
