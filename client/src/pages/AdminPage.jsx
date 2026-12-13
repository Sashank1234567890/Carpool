import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { ErrorState, LoadingState } from "../components/StateViews.jsx";

export function AdminPage() {
    const [driverPending, setDriverPending] = useState({ drivers: [], vehicles: [] });
    const [studentPending, setStudentPending] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [trustDomain, setTrustDomain] = useState(true);

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const [dRes, sRes] = await Promise.all([
                apiFetch("/api/admin/driver-verification/pending"),
                apiFetch("/api/admin/student-verification/pending")
            ]);
            setDriverPending(dRes.data || { drivers: [], vehicles: [] });
            setStudentPending(sRes.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const reviewDriver = async (type, id, decision) => {
        try {
            await apiFetch(`/api/admin/driver-verification/${type}/${id}/review`, {
                method: "PATCH",
                body: JSON.stringify({
                    decision,
                    ...(decision !== "APPROVED" ? { rejectionReason: "Verification requirements not met" } : {})
                })
            });
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const reviewStudent = async (id, decision) => {
        try {
            await apiFetch(`/api/admin/student-verification/${id}/review`, {
                method: "PATCH",
                body: JSON.stringify({
                    decision,
                    trustDomain: decision === "VERIFIED" ? trustDomain : false,
                    ...(decision !== "VERIFIED" ? { rejectionReason: "Document could not be verified" } : {})
                })
            });
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <LoadingState label="Loading admin queues..." />;

    return (
        <div className="space-y-6">
            <h1 className="text-lg font-bold text-slate-900">Admin Dashboard</h1>
            {error && <ErrorState message={error} onRetry={load} />}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Pending Driver Applications ({driverPending.drivers?.length || 0})</h2>
                {(driverPending.drivers || []).map((d) => (
                    <div key={d._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm">
                        <div>
                            <p className="font-semibold">{d.userId?.name || "Driver"} • {d.licenseNumber}</p>
                            <p className="text-xs text-slate-500">Doc: {d.licenseDocumentKey}</p>
                        </div>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => reviewDriver("drivers", d._id, "APPROVED")} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white">Approve</button>
                            <button type="button" onClick={() => reviewDriver("drivers", d._id, "REJECTED")} className="rounded border px-3 py-1 text-xs">Reject</button>
                        </div>
                    </div>
                ))}

                <h2 className="pt-2 text-sm font-bold text-slate-900">Pending Vehicles ({driverPending.vehicles?.length || 0})</h2>
                {(driverPending.vehicles || []).map((v) => (
                    <div key={v._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm">
                        <div>
                            <p className="font-semibold">{v.vehicleModel} ({v.vehicleNumber})</p>
                            <p className="text-xs text-slate-500">RC: {v.rcDocumentKey}</p>
                        </div>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => reviewDriver("vehicles", v._id, "APPROVED")} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white">Approve</button>
                            <button type="button" onClick={() => reviewDriver("vehicles", v._id, "REJECTED")} className="rounded border px-3 py-1 text-xs">Reject</button>
                        </div>
                    </div>
                ))}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">Pending Student Verifications ({studentPending.length})</h2>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <input type="checkbox" checked={trustDomain} onChange={(e) => setTrustDomain(e.target.checked)} />
                        Auto-trust college domain on approval
                    </label>
                </div>
                {studentPending.map((s) => (
                    <div key={s._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm">
                        <div>
                            <p className="font-semibold">{s.userId?.name} • {s.collegeName}</p>
                            <p className="text-xs text-slate-500">{s.collegeEmail} • Doc: {s.documentKey}</p>
                        </div>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => reviewStudent(s._id, "VERIFIED")} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white">Verify</button>
                            <button type="button" onClick={() => reviewStudent(s._id, "REJECTED")} className="rounded border px-3 py-1 text-xs">Reject</button>
                        </div>
                    </div>
                ))}
            </section>
        </div>
    );
}
