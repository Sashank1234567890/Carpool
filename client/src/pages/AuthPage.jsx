import { useState } from "react";
import { useNavigate } from "react-router";
import { Car, KeyRound, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.jsx";

export function AuthPage() {
    const { login } = useAuth();
    const navigate = useNavigate();

    const [mode, setMode] = useState("login"); // login | register | otp
    const [form, setForm] = useState({
        name: "",
        email: "",
        password: "",
        age: 18,
        gender: "PREFER_NOT_TO_SAY",
        role: "RIDER",
        licenseNumber: "",
        licenseDocumentKey: "",
        licenseExpiryDate: "",
        otp: ""
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");

    const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setInfo("");
        setBusy(true);
        try {
            if (mode === "login") {
                await login(form.email, form.password);
                navigate("/");
            } else if (mode === "register") {
                await apiFetch("/api/auth/register", {
                    method: "POST",
                    body: JSON.stringify({
                        name: form.name,
                        email: form.email,
                        password: form.password,
                        age: Number(form.age),
                        gender: form.gender,
                        role: form.role,
                        ...(form.role === "DRIVER" ? {
                            licenseNumber: form.licenseNumber,
                            licenseDocumentKey: form.licenseDocumentKey,
                            licenseExpiryDate: form.licenseExpiryDate
                        } : {})
                    })
                });
                setInfo(
                    form.role === "DRIVER"
                        ? "Account created! Verify your email OTP, then wait for admin approval before logging in."
                        : "Account created! Enter the 6-digit OTP sent to your email."
                );
                setMode("otp");
            } else {
                await apiFetch("/api/auth/verify-email", {
                    method: "POST",
                    body: JSON.stringify({ email: form.email, otp: form.otp })
                });
                setInfo("Email verified! You can now log in.");
                setMode("login");
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleResend = async () => {
        setError("");
        setInfo("");
        try {
            await apiFetch("/api/auth/resend-otp", {
                method: "POST",
                body: JSON.stringify({ email: form.email })
            });
            setInfo("A new OTP has been sent.");
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="mx-auto mt-4 max-w-md sm:mt-10">
            <div className="mb-5 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md">
                    <Car className="h-6 w-6" />
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Welcome to CabPool</h1>
                <p className="mt-1 text-xs text-slate-500">Share cabs, split fares, and travel safely.</p>
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-lg shadow-slate-200/50 sm:p-6">
                <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
                    <button
                        type="button"
                        onClick={() => { setMode("login"); setError(""); }}
                        className={`rounded-xl py-2 text-xs font-semibold transition ${mode === "login" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
                    >
                        Log In
                    </button>
                    <button
                        type="button"
                        onClick={() => { setMode("register"); setError(""); }}
                        className={`rounded-xl py-2 text-xs font-semibold transition ${mode === "register" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
                    >
                        Create Account
                    </button>
                </div>

                {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">{error}</p>}
                {info && <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700">{info}</p>}

                <form onSubmit={handleSubmit} className="space-y-3.5">
                    {mode === "register" && (
                        <>
                            <div>
                                <label htmlFor="name" className="block text-xs font-semibold text-slate-700">Full Name</label>
                                <div className="relative mt-1">
                                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                    <input id="name" required placeholder="Sashank Juyal" value={form.name} onChange={update("name")} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label htmlFor="age" className="block text-xs font-semibold text-slate-700">Age (18+)</label>
                                    <input id="age" type="number" min={18} max={100} required value={form.age} onChange={update("age")} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none" />
                                </div>
                                <div>
                                    <label htmlFor="role" className="block text-xs font-semibold text-slate-700">Account Type</label>
                                    <select id="role" value={form.role} onChange={update("role")} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none">
                                        <option value="RIDER">Rider</option>
                                        <option value="DRIVER">Driver</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label htmlFor="gender" className="block text-xs font-semibold text-slate-700">Gender (Optional)</label>
                                <select id="gender" value={form.gender} onChange={update("gender")} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none">
                                    <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                                    <option value="MALE">Male</option>
                                    <option value="FEMALE">Female</option>
                                    <option value="OTHER">Other</option>
                                </select>
                            </div>

                            {form.role === "DRIVER" && (
                                <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                                    <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                                        <ShieldCheck className="h-4 w-4 text-amber-600" />
                                        Driver Verification (required before login)
                                    </p>
                                    <input id="licenseNumber" required placeholder="Licence Number (e.g. DL01 20220012345)" value={form.licenseNumber} onChange={update("licenseNumber")} className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm" />
                                    <input id="licenseDocumentKey" required placeholder="Licence Document Key / URL" value={form.licenseDocumentKey} onChange={update("licenseDocumentKey")} className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm" />
                                    <div>
                                        <label htmlFor="licenseExpiryDate" className="block text-[11px] font-medium text-amber-900">Licence Expiry Date</label>
                                        <input id="licenseExpiryDate" type="date" required value={form.licenseExpiryDate} onChange={update("licenseExpiryDate")} className="mt-1 w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm" />
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    <div>
                        <label htmlFor="email" className="block text-xs font-semibold text-slate-700">Email</label>
                        <div className="relative mt-1">
                            <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                            <input id="email" type="email" required placeholder="you@example.com" value={form.email} onChange={update("email")} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
                        </div>
                    </div>

                    {mode !== "otp" && (
                        <div>
                            <label htmlFor="password" className="block text-xs font-semibold text-slate-700">Password</label>
                            <div className="relative mt-1">
                                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                <input id="password" type="password" required minLength={8} placeholder="••••••••" value={form.password} onChange={update("password")} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
                            </div>
                        </div>
                    )}

                    {mode === "otp" && (
                        <div>
                            <label htmlFor="otp" className="block text-xs font-semibold text-slate-700">6-digit Email OTP</label>
                            <div className="relative mt-1">
                                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                <input id="otp" required pattern="[0-9]{6}" maxLength={6} placeholder="123456" value={form.otp} onChange={update("otp")} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm tracking-[0.25em] focus:border-indigo-500 focus:bg-white focus:outline-none" />
                            </div>
                            <button type="button" onClick={handleResend} className="mt-2 text-xs font-semibold text-indigo-600 hover:underline">
                                Resend OTP
                            </button>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                    >
                        {busy ? "Please wait..." : mode === "login" ? "Log In" : mode === "register" ? "Create Account" : "Verify Email"}
                    </button>
                </form>
            </div>
        </div>
    );
}
