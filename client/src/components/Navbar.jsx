import { Link, NavLink, useNavigate } from "react-router";
import { Bell, Briefcase, Car, Compass, Gauge, LogOut, Shield, ShieldCheck, User } from "lucide-react";
import { useAuth } from "../hooks/useAuth.jsx";

const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
        isActive
            ? "bg-indigo-50 text-indigo-700"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

const mobileTabClass = ({ isActive }) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition ${
        isActive ? "text-indigo-600" : "text-slate-500 hover:text-slate-800"
    }`;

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
        <>
            <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
                    <Link
                        to="/"
                        className="flex items-center gap-2.5 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
                            <Car className="h-4 w-4" />
                        </span>
                        <span className="text-lg font-extrabold tracking-tight text-slate-900">CabPool</span>
                        {user?.isVerifiedStudent && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <ShieldCheck className="h-3 w-3" />
                                Student
                            </span>
                        )}
                    </Link>

                    {user ? (
                        <>
                            <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
                                <NavLink to="/" end className={navLinkClass}>
                                    <Compass className="h-4 w-4" />
                                    Home
                                </NavLink>
                                <NavLink to="/my-trips" className={navLinkClass}>
                                    <Briefcase className="h-4 w-4" />
                                    My Trips
                                </NavLink>
                                <NavLink to="/notifications" className={navLinkClass}>
                                    <Bell className="h-4 w-4" />
                                    Alerts
                                </NavLink>
                                {isDriver && (
                                    <NavLink to="/driver" className={navLinkClass}>
                                        <Gauge className="h-4 w-4" />
                                        Driver
                                    </NavLink>
                                )}
                                {isAdmin && (
                                    <NavLink to="/admin" className={navLinkClass}>
                                        <Shield className="h-4 w-4" />
                                        Admin
                                    </NavLink>
                                )}
                                <NavLink to="/profile" className={navLinkClass}>
                                    <User className="h-4 w-4" />
                                    Profile
                                </NavLink>
                            </nav>

                            <div className="flex items-center gap-2">
                                <Link
                                    to="/notifications"
                                    aria-label="Notifications"
                                    className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 sm:hidden"
                                >
                                    <Bell className="h-4 w-4" />
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    aria-label="Logout"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">Logout</span>
                                </button>
                            </div>
                        </>
                    ) : (
                        <Link
                            to="/auth"
                            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                        >
                            Sign in
                        </Link>
                    )}
                </div>
            </header>

            {user && (
                <nav
                    aria-label="Mobile navigation"
                    className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur-md sm:hidden"
                >
                    <NavLink to="/" end className={mobileTabClass}>
                        <Compass className="h-5 w-5" />
                        <span>Explore</span>
                    </NavLink>
                    <NavLink to="/my-trips" className={mobileTabClass}>
                        <Briefcase className="h-5 w-5" />
                        <span>My Trips</span>
                    </NavLink>
                    {isDriver && (
                        <NavLink to="/driver" className={mobileTabClass}>
                            <Gauge className="h-5 w-5" />
                            <span>Driver</span>
                        </NavLink>
                    )}
                    {isAdmin && (
                        <NavLink to="/admin" className={mobileTabClass}>
                            <Shield className="h-5 w-5" />
                            <span>Admin</span>
                        </NavLink>
                    )}
                    <NavLink to="/profile" className={mobileTabClass}>
                        <User className="h-5 w-5" />
                        <span>Profile</span>
                    </NavLink>
                </nav>
            )}
        </>
    );
}
