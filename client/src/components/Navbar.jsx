import { Link, useNavigate } from "react-router";
import { Bell, Car, Compass, Gauge, LogOut, ShieldCheck, User } from "lucide-react";
import { useAuth } from "../hooks/useAuth.jsx";

export function Navbar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = async () => {
        await logout();
        navigate("/auth");
    };

    const isDriver = user?.roles?.includes("DRIVER");
    const isAdmin = user?.roles?.includes("ADMIN");

    return (
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
                <Link
                    to="/"
                    className="flex items-center gap-2 rounded font-bold text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <Car className="h-5 w-5" />
                    <span className="text-lg tracking-tight">CabPool</span>
                    {user?.isVerifiedStudent && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            Student
                        </span>
                    )}
                </Link>

                <nav aria-label="Primary" className="flex flex-wrap items-center gap-1 text-xs sm:gap-1.5 sm:text-sm">
                    {user ? (
                        <>
                            <Link to="/" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-700 hover:bg-slate-100">
                                <Compass className="h-3.5 w-3.5" />
                                <span>Home</span>
                            </Link>
                            <Link to="/my-trips" className="rounded-lg px-2 py-1.5 text-slate-700 hover:bg-slate-100">
                                My Trips
                            </Link>
                            <Link to="/notifications" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-700 hover:bg-slate-100">
                                <Bell className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Alerts</span>
                            </Link>
                            {isDriver && (
                                <Link to="/driver" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-700 hover:bg-slate-100">
                                    <Gauge className="h-3.5 w-3.5" />
                                    <span>Driver</span>
                                </Link>
                            )}
                            {isAdmin && (
                                <Link to="/admin" className="rounded-lg px-2 py-1.5 font-medium text-amber-700 hover:bg-amber-50">
                                    Admin
                                </Link>
                            )}
                            <Link to="/profile" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-700 hover:bg-slate-100">
                                <User className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Profile</span>
                            </Link>
                            <button
                                type="button"
                                onClick={handleLogout}
                                aria-label="Logout"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <LogOut className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Logout</span>
                            </button>
                        </>
                    ) : (
                        <Link
                            to="/auth"
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700"
                        >
                            Sign in
                        </Link>
                    )}
                </nav>
            </div>
        </header>
    );
}
