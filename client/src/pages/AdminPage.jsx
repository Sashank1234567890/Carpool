import { useEffect, useState } from "react";
import { AlertTriangle, CarFront, GraduationCap, Shield, Users } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.jsx";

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

    if (loading) return <LoadingState label="Loading admin console..." />;

    return (
        <div className="space-y-4">
            <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900">
                <Shield className="h-5 w-5 text-amber-600" />
                Admin Console
            </h1>
            {error && <ErrorState message={error} onRetry={load} />}

            {stats && (
                <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {[
                        ["Users", stats.totalUsers, "text-slate-900"],
                        ["Students", stats.verifiedStudents, "text-emerald-700"],
                        ["Drivers", stats.approvedDrivers, "text-indigo-700"],
                        ["Trips", stats.totalTrips, "text-slate-900"],
                        ["Bookings", stats.totalBookings, "text-slate-900"],
                        ["Open Reports", stats.openReports, "text-red-600"]
                    ].map(([label, val, color]) => (
                        <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 text-center shadow-2xs">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                            <p className={`mt-1 text-xl font-extrabold ${color}`}>{val}</p>
                        </div>
                    ))}
                </section>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
                <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <CarFront className="h-4 w-4 text-indigo-600" />
                        Drivers ({driverPending.drivers?.length || 0}) &amp; Vehicles ({driverPending.vehicles?.length || 0})
                    </h2>

                    {(driverPending.drivers || []).length === 0 && (driverPending.vehicles || []).length === 0 ? (
                        <EmptyState title="No pending driver/vehicle reviews" />
                    ) : (
                        <div className="space-y-2.5">
                            {(driverPending.drivers || []).map((d) => (
                                <div key={d._id} className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            {d.profilePhotoUrl ? (
                                                <img src={d.profilePhotoUrl} loading="lazy" alt="Driver" className="h-12 w-12 rounded-xl object-cover" />
                                            ) : (
                                                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-[10px] font-bold text-amber-800">No Photo</span>
                                            )}
                                            <div>
                                                <p className="font-bold text-slate-900">{d.userId?.name || "Driver"} • {d.licenseNumber}</p>
                                                <p className="text-xs text-slate-500">
                                                    Doc: {d.licenseDocumentKey}
                                                    {d.licenseSignedUrl && (
                                                        <a href={d.licenseSignedUrl} target="_blank" rel="noreferrer" className="ml-2 font-semibold text-indigo-600 underline">
                                                            View Licence
                                                        </a>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            <button type="button" onClick={() => reviewDriver("drivers", d._id, "APPROVED")} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                                            <button type="button" onClick={() => reviewDriver("drivers", d._id, "RESUBMISSION_REQUIRED")} className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">Re-upload</button>
                                            <button type="button" onClick={() => reviewDriver("drivers", d._id, "REJECTED")} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold">Reject</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {(driverPending.vehicles || []).map((v) => (
                                <div key={v._id} className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <p className="font-bold text-slate-900">{v.vehicleModel} ({v.vehicleNumber})</p>
                                            <p className="text-xs text-slate-500">RC: {v.rcDocumentKey}</p>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            <button type="button" onClick={() => reviewDriver("vehicles", v._id, "APPROVED")} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                                            <button type="button" onClick={() => reviewDriver("vehicles", v._id, "RESUBMISSION_REQUIRED")} className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">Re-upload</button>
                                            <button type="button" onClick={() => reviewDriver("vehicles", v._id, "REJECTED")} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold">Reject</button>
                                        </div>
                                    </div>
                                    {v.photoUrls?.length > 0 && (
                                        <div className="flex flex-wrap gap-2">
                                            {v.photoUrls.map((p) => (
                                                <img key={p.key} src={p.url} loading="lazy" alt={v.vehicleModel} className="h-16 w-24 rounded-xl object-cover border border-slate-200" />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                            <GraduationCap className="h-4 w-4 text-emerald-600" />
                            Student Verifications ({studentPending.length})
                        </h2>
                        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                            <input type="checkbox" checked={trustDomain} onChange={(e) => setTrustDomain(e.target.checked)} className="accent-emerald-600" />
                            Auto-trust domain
                        </label>
                    </div>
                    {studentPending.length === 0 ? (
                        <EmptyState title="No pending student verifications" />
                    ) : (
                        <div className="space-y-2.5">
                            {studentPending.map((s) => (
                                <div key={s._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-sm">
                                    <div>
                                        <p className="font-bold text-slate-900">{s.userId?.name} • {s.collegeName}</p>
                                        <p className="text-xs text-slate-500">{s.collegeEmail} • Doc: {s.documentKey}</p>
                                    </div>
                                    <div className="flex gap-2">
                                        <button type="button" onClick={() => reviewStudent(s._id, "VERIFIED")} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Verify</button>
                                        <button type="button" onClick={() => reviewStudent(s._id, "REJECTED")} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold">Reject</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                    Safety Reports ({reports.length})
                </h2>
                {reports.length === 0 ? (
                    <EmptyState title="No safety reports" />
                ) : (
                    <div className="grid gap-2.5 md:grid-cols-2">
                        {reports.map((r) => (
                            <div key={r._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm">
                                <div>
                                    <p className="font-bold text-slate-900">{r.category} • <span className="text-indigo-600">{r.status}</span></p>
                                    <p className="text-xs text-slate-600">Reported: {r.reportedUserId?.name} ({r.reportedUserId?.email})</p>
                                    <p className="text-xs text-slate-500">{r.description}</p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {r.status === "OPEN" && (
                                        <>
                                            <button type="button" onClick={() => resolveReport(r._id, "RESOLVED")} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Resolve</button>
                                            <button type="button" onClick={() => resolveReport(r._id, "DISMISSED")} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold">Dismiss</button>
                                        </>
                                    )}
                                    {r.reportedUserId?._id && !r.reportedUserId?.suspendedAt && (
                                        <button type="button" onClick={() => suspendUser(r.reportedUserId._id)} className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">Suspend</button>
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
