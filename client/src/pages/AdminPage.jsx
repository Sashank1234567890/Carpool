import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { ErrorState, LoadingState } from "../components/StateViews.jsx";

export function AdminPage() {
    const [driverPending, setDriverPending] = useState({ drivers: [], vehicles: [] });
    const [studentPending, setStudentPending] = useState([]);
    const [reports, setReports] = useState([]);
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [trustDomain, setTrustDomain] = useState(true);

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const [dRes, sRes, rRes, stRes] = await Promise.all([
                apiFetch("/api/admin/driver-verification/pending"),
                apiFetch("/api/admin/student-verification/pending"),
                apiFetch("/api/admin/reports"),
                apiFetch("/api/admin/stats")
            ]);
            setDriverPending(dRes.data || { drivers: [], vehicles: [] });
            setStudentPending(sRes.data || []);
            setReports(rRes.data?.items || []);
            setStats(stRes.data || null);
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

    const resolveReport = async (id, status) => {
        try {
            await apiFetch(`/api/admin/reports/${id}`, {
                method: "PATCH",
                body: JSON.stringify({ status })
            });
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const suspendUser = async (userId) => {
        try {
            await apiFetch(`/api/admin/users/${userId}/suspend`, { method: "POST", body: JSON.stringify({}) });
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

            {stats && (
                <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-xs text-slate-500">Users</p>
                        <p className="text-lg font-bold text-slate-900">{stats.totalUsers}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-xs text-slate-500">Verified Students</p>
                        <p className="text-lg font-bold text-emerald-700">{stats.verifiedStudents}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-xs text-slate-500">Approved Drivers</p>
                        <p className="text-lg font-bold text-indigo-700">{stats.approvedDrivers}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-xs text-slate-500">Trips</p>
                        <p className="text-lg font-bold text-slate-900">{stats.totalTrips}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-xs text-slate-500">Bookings</p>
                        <p className="text-lg font-bold text-slate-900">{stats.totalBookings}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-xs text-slate-500">Open Reports</p>
                        <p className="text-lg font-bold text-red-600">{stats.openReports}</p>
                    </div>
                </section>
            )}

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

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Safety Reports ({reports.length})</h2>
                {reports.map((r) => (
                    <div key={r._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm">
                        <div>
                            <p className="font-semibold">{r.category} • {r.status}</p>
                            <p className="text-xs text-slate-600">Reported: {r.reportedUserId?.name} ({r.reportedUserId?.email})</p>
                            <p className="text-xs text-slate-500">{r.description}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {r.status === "OPEN" && (
                                <>
                                    <button type="button" onClick={() => resolveReport(r._id, "RESOLVED")} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">Resolve</button>
                                    <button type="button" onClick={() => resolveReport(r._id, "DISMISSED")} className="rounded border px-2.5 py-1 text-xs">Dismiss</button>
                                </>
                            )}
                            {r.reportedUserId?._id && !r.reportedUserId?.suspendedAt && (
                                <button type="button" onClick={() => suspendUser(r.reportedUserId._id)} className="rounded bg-red-600 px-2.5 py-1 text-xs text-white">Suspend User</button>
                            )}
                        </div>
                    </div>
                ))}
            </section>
        </div>
    );
}
