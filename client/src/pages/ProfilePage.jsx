import { useState } from "react";
import { useNavigate } from "react-router";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";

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

    return (
        <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h1 className="text-lg font-bold text-slate-900">Profile</h1>
                <div className="mt-2 space-y-1 text-sm text-slate-700">
                    <p><span className="font-medium">Name:</span> {user?.name}</p>
                    <p><span className="font-medium">Email:</span> {user?.email}</p>
                    <p><span className="font-medium">Roles:</span> {user?.roles?.join(", ")}</p>
                    <p>
                        <span className="font-medium">Student Badge:</span>{" "}
                        {user?.isVerifiedStudent ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                Verified ({user.studentDomain})
                            </span>
                        ) : (
                            <span className="text-slate-500">Not verified</span>
                        )}
                    </p>
                </div>
            </section>

            {!user?.isVerifiedStudent && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                    <h2 className="text-sm font-bold text-slate-900">Verify Indian College Student Status</h2>
                    <p className="text-xs text-slate-500">
                        Indian academic emails (<code>.ac.in</code>, <code>.edu.in</code>, etc.) verify automatically via OTP. Other college domains go to quick admin review.
                    </p>
                    {msg && <p className="rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-700">{msg}</p>}
                    {error && <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}

                    {!otpSent ? (
                        <form onSubmit={requestCollegeOtp} className="space-y-2.5">
                            <input required placeholder="College Name (e.g. IIT Delhi)" value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            <input type="email" required placeholder="College Email" value={collegeEmail} onChange={(e) => setCollegeEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                                Send College OTP
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={verifyCollegeOtp} className="space-y-2.5">
                            <input required pattern="[0-9]{6}" maxLength={6} placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            {!autoEligible && (
                                <input required placeholder="Student ID Card Document Key / URL" value={documentKey} onChange={(e) => setDocumentKey(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            )}
                            <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
                                Verify Student Status
                            </button>
                        </form>
                    )}
                </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-slate-900">Privacy Notice & Account Deletion</h2>
                <p className="text-xs text-slate-600">
                    Phone numbers are only shared between accepted members of the same trip. Exact cab locations are never shown to browsing users.
                </p>
                <button
                    type="button"
                    onClick={handleDeleteAccount}
                    className="rounded-lg border border-red-300 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                    Delete My Account
                </button>
            </section>
        </div>
    );
}
