import { useState } from "react";
import { useNavigate } from "react-router";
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
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex gap-2 border-b border-slate-100 pb-3">
                <button
                    type="button"
                    onClick={() => { setMode("login"); setError(""); }}
                    className={`flex-1 rounded-lg py-2 text-sm font-medium ${mode === "login" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}
                >
                    Login
                </button>
                <button
                    type="button"
                    onClick={() => { setMode("register"); setError(""); }}
                    className={`flex-1 rounded-lg py-2 text-sm font-medium ${mode === "register" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}
                >
                    Sign Up
                </button>
            </div>

            {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
            {info && <p className="mb-3 rounded-lg bg-emerald-50 p-2.5 text-sm text-emerald-700">{info}</p>}

            <form onSubmit={handleSubmit} className="space-y-3">
                {mode === "register" && (
                    <>
                        <div>
                            <label htmlFor="name" className="block text-xs font-medium text-slate-700">Full Name</label>
                            <input id="name" required value={form.name} onChange={update("name")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="age" className="block text-xs font-medium text-slate-700">Age (18+)</label>
                                <input id="age" type="number" min={18} max={100} required value={form.age} onChange={update("age")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                            </div>
                            <div>
                                <label htmlFor="role" className="block text-xs font-medium text-slate-700">Account Type</label>
                                <select id="role" value={form.role} onChange={update("role")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                                    <option value="RIDER">Rider</option>
                                    <option value="DRIVER">Driver</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="gender" className="block text-xs font-medium text-slate-700">Gender (Optional)</label>
                            <select id="gender" value={form.gender} onChange={update("gender")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                                <option value="MALE">Male</option>
                                <option value="FEMALE">Female</option>
                                <option value="OTHER">Other</option>
                            </select>
                        </div>
                        {form.role === "DRIVER" && (
                            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                                <p className="text-xs font-semibold text-amber-900">
                                    Driver Verification (admin approval required before login)
                                </p>
                                <div>
                                    <label htmlFor="licenseNumber" className="block text-xs font-medium text-slate-700">Licence Number</label>
                                    <input id="licenseNumber" required placeholder="DL01 20220012345" value={form.licenseNumber} onChange={update("licenseNumber")} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                                </div>
                                <div>
                                    <label htmlFor="licenseDocumentKey" className="block text-xs font-medium text-slate-700">Licence Document Key / URL</label>
                                    <input id="licenseDocumentKey" required placeholder="docs/dl-front.jpg" value={form.licenseDocumentKey} onChange={update("licenseDocumentKey")} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                                </div>
                                <div>
                                    <label htmlFor="licenseExpiryDate" className="block text-xs font-medium text-slate-700">Licence Expiry Date</label>
                                    <input id="licenseExpiryDate" type="date" required value={form.licenseExpiryDate} onChange={update("licenseExpiryDate")} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                                </div>
                            </div>
                        )}
                    </>
                )}

                <div>
                    <label htmlFor="email" className="block text-xs font-medium text-slate-700">Email</label>
                    <input id="email" type="email" required value={form.email} onChange={update("email")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>

                {mode !== "otp" && (
                    <div>
                        <label htmlFor="password" className="block text-xs font-medium text-slate-700">Password</label>
                        <input id="password" type="password" required minLength={8} value={form.password} onChange={update("password")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                )}

                {mode === "otp" && (
                    <div>
                        <label htmlFor="otp" className="block text-xs font-medium text-slate-700">6-digit Email OTP</label>
                        <input id="otp" required pattern="[0-9]{6}" maxLength={6} value={form.otp} onChange={update("otp")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-widest" />
                        <button type="button" onClick={handleResend} className="mt-1.5 text-xs text-indigo-600 hover:underline">
                            Resend OTP
                        </button>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                    {busy ? "Please wait..." : mode === "login" ? "Log In" : mode === "register" ? "Create Account" : "Verify Email"}
                </button>
            </form>
        </div>
    );
}
