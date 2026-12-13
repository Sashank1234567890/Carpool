import { useState } from "react";
import { useNavigate } from "react-router";
import { GraduationCap, Lock, Mail, ShieldAlert, ShieldCheck, Trash2, User } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { ImageUploader } from "../components/ImageUploader.jsx";

export function ProfilePage() {
    const { user, refreshUser, setUser } = useAuth();
    const navigate = useNavigate();

    const [collegeName, setCollegeName] = useState("");
    const [collegeEmail, setCollegeEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [documentKey, setDocumentKey] = useState("");
    const [otpSent, setOtpSent] = useState(false);
    const [autoEligible, setAutoEligible] = useState(true);
    const [msg, setMsg] = useState("");
    const [error, setError] = useState("");

    const requestCollegeOtp = async (e) => {
        e.preventDefault();
        setError("");
        setMsg("");
        try {
            const res = await apiFetch("/api/student-verification/request-otp", {
                method: "POST",
                body: JSON.stringify({ collegeName, collegeEmail })
            });
            setOtpSent(true);
            setAutoEligible(Boolean(res.data?.autoEligible));
            setMsg("OTP sent to your college email!");
        } catch (err) {
            setError(err.message);
        }
    };

    const verifyCollegeOtp = async (e) => {
        e.preventDefault();
        setError("");
        setMsg("");
        try {
            const res = await apiFetch("/api/student-verification/verify-otp", {
                method: "POST",
                body: JSON.stringify({
                    collegeName,
                    collegeEmail,
                    otp,
                    ...(documentKey ? { documentKey } : {})
                })
            });
            setMsg(res.message);
            await refreshUser();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleDeleteAccount = async () => {
        if (!window.confirm("Delete your account? Future trips will be cancelled and personal details removed.")) {
            return;
        }
        try {
            await apiFetch("/api/auth/me", { method: "DELETE" });
            setUser(null);
            navigate("/auth");
        } catch (err) {
            setError(err.message);
        }
    };

    const initials = (user?.name || "U").slice(0, 2).toUpperCase();

    return (
        <div className="grid gap-4 lg:grid-cols-12">
            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-5">
                <div className="flex items-center gap-3.5">
                    {user?.profilePhoto ? (
                        <img src={user.profilePhoto} loading="lazy" alt={user.name} className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-sm" />
                    ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-lg font-extrabold text-white shadow-sm">
                            {initials}
                        </span>
                    )}
                    <div>
                        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">{user?.name}</h1>
                        <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Mail className="h-3.5 w-3.5" />
                            {user?.email}
                        </p>
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-slate-500">Account Role</p>
                        <p className="mt-0.5 font-bold text-slate-900">{user?.roles?.join(", ")}</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-slate-500">Student Status</p>
                        {user?.isVerifiedStudent ? (
                            <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-emerald-700">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                {user.studentDomain}
                            </p>
                        ) : (
                            <p className="mt-0.5 font-semibold text-slate-600">Standard</p>
                        )}
                    </div>
                </div>

                <div className="mt-4">
                    <ImageUploader
                        endpoint="/api/media/profile-photo"
                        label="Update Profile Photo (EXIF/GPS stripped)"
                        onUploaded={() => refreshUser()}
                    />
                </div>

                <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <Lock className="h-3.5 w-3.5 text-indigo-600" />
                        Privacy &amp; Data Protection
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        Phone numbers are shared only between accepted members of the same trip. Exact live cab GPS is hidden from browsing users.
                    </p>
                    <button
                        type="button"
                        onClick={handleDeleteAccount}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete My Account
                    </button>
                </div>
            </section>

            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
                <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <GraduationCap className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900">Indian College Student Verification</h2>
                        <p className="text-xs text-slate-500">
                            <code>.ac.in</code> / <code>.edu.in</code> emails verify automatically via OTP. Other colleges go to quick admin review.
                        </p>
                    </div>
                </div>

                {user?.isVerifiedStudent ? (
                    <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                        <p className="flex items-center gap-2 font-bold">
                            <ShieldCheck className="h-5 w-5" />
                            You are verified ({user.studentDomain})
                        </p>
                        <p className="mt-1 text-xs text-emerald-700">
                            You can filter for student-only rides and repost your accepted bookings for verified college students.
                        </p>
                    </div>
                ) : (
                    <div className="mt-4 space-y-3">
                        {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">{msg}</p>}
                        {error && (
                            <p role="alert" className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                                <ShieldAlert className="h-4 w-4 shrink-0" />
                                {error}
                            </p>
                        )}

                        {!otpSent ? (
                            <form onSubmit={requestCollegeOtp} className="space-y-3">
                                <div>
                                    <label htmlFor="collegeName" className="block text-xs font-semibold text-slate-700">College Name</label>
                                    <input id="collegeName" required placeholder="e.g. IIT Delhi / DTU" value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none" />
                                </div>
                                <div>
                                    <label htmlFor="collegeEmail" className="block text-xs font-semibold text-slate-700">College Email</label>
                                    <input id="collegeEmail" type="email" required placeholder="you@college.ac.in" value={collegeEmail} onChange={(e) => setCollegeEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none" />
                                </div>
                                <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700">
                                    Send College OTP
                                </button>
                            </form>
                        ) : (
                            <form onSubmit={verifyCollegeOtp} className="space-y-3">
                                <div>
                                    <label htmlFor="collegeOtp" className="block text-xs font-semibold text-slate-700">6-digit College OTP</label>
                                    <input id="collegeOtp" required pattern="[0-9]{6}" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm tracking-[0.25em] focus:border-indigo-500 focus:bg-white focus:outline-none" />
                                </div>
                                {!autoEligible && (
                                    <div>
                                        <label htmlFor="docKey" className="block text-xs font-semibold text-slate-700">Student ID Card Document Key / URL</label>
                                        <input id="docKey" required placeholder="docs/college-id.jpg" value={documentKey} onChange={(e) => setDocumentKey(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none" />
                                    </div>
                                )}
                                <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700">
                                    Verify Student Status
                                </button>
                            </form>
                        )}
                    </div>
                )}
            </section>
        </div>
    );
}
