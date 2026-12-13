import { Fragment } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { Menu, MenuButton, MenuItem, MenuItems, Transition } from "@headlessui/react";
import { motion } from "framer-motion";
import {
    Bell,
    Briefcase,
    Car,
    ChevronDown,
    Compass,
    Gauge,
    LogOut,
    Shield,
    ShieldCheck,
    User
} from "lucide-react";
import { useAuth } from "../hooks/useAuth.jsx";

const mobileTabClass = ({ isActive }) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition ${
        isActive ? "text-indigo-600" : "text-slate-500 hover:text-slate-800"
    }`;

export function Navbar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const handleLogout = async () => {
        await logout();
        navigate("/auth");
    };

    const isDriver = user?.roles?.includes("DRIVER");
    const isAdmin = user?.roles?.includes("ADMIN");
    const initials = (user?.name || "U").slice(0, 2).toUpperCase();

    const desktopLinks = [
        { to: "/", label: "Explore", icon: Compass },
        { to: "/my-trips", label: "My Trips", icon: Briefcase },
        { to: "/notifications", label: "Alerts", icon: Bell },
        ...(isDriver ? [{ to: "/driver", label: "Driver", icon: Gauge }] : []),
        ...(isAdmin ? [{ to: "/admin", label: "Admin", icon: Shield }] : [])
    ];

    return (
        <>
            <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
                    <Link
                        to="/"
                        className="flex items-center gap-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-600 text-white shadow-sm">
                            <Car className="h-4.5 w-4.5" />
                        </span>
                        <div className="flex items-center gap-2">
                            <span className="font-display text-lg font-extrabold tracking-tight text-slate-950">
                                CabPool
                            </span>
                            {user?.isVerifiedStudent && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                    <ShieldCheck className="h-3 w-3" />
                                    Student
                                </span>
                            )}
                        </div>
                    </Link>

                    {user ? (
                        <>
                            <nav
                                aria-label="Primary"
                                className="hidden items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 sm:flex"
                            >
                                {desktopLinks.map((item) => {
                                    const Icon = item.icon;
                                    const active = item.to === "/"
                                        ? location.pathname === "/"
                                        : location.pathname.startsWith(item.to);
                                    return (
                                        <Link
                                            key={item.to}
                                            to={item.to}
                                            className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                                                active ? "text-indigo-700" : "text-slate-600 hover:text-slate-900"
                                            }`}
                                        >
                                            {active && (
                                                <motion.span
                                                    layoutId="nav-active-pill"
                                                    transition={{ type: "spring", stiffness: 450, damping: 32 }}
                                                    className="absolute inset-0 rounded-xl bg-white shadow-xs"
                                                />
                                            )}
                                            <Icon className="relative z-10 h-3.5 w-3.5" />
                                            <span className="relative z-10">{item.label}</span>
                                        </Link>
                                    );
                                })}
                            </nav>

                            <div className="flex items-center gap-2">
                                <Link
                                    to="/notifications"
                                    aria-label="Notifications"
                                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-2xs hover:bg-slate-50 sm:hidden"
                                >
                                    <Bell className="h-4 w-4" />
                                </Link>

                                <Menu as="div" className="relative">
                                    <MenuButton className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white py-1 pl-1.5 pr-2.5 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-[11px] font-bold text-white">
                                            {initials}
                                        </span>
                                        <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
                                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                    </MenuButton>

                                    <Transition
                                        as={Fragment}
                                        enter="transition ease-out duration-120"
                                        enterFrom="transform opacity-0 scale-95"
                                        enterTo="transform opacity-100 scale-100"
                                        leave="transition ease-in duration-90"
                                        leaveFrom="transform opacity-100 scale-100"
                                        leaveTo="transform opacity-0 scale-95"
                                    >
                                        <MenuItems className="absolute right-0 mt-2 w-52 origin-top-right rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl focus:outline-none">
                                            <div className="border-b border-slate-100 px-3 py-2">
                                                <p className="truncate text-xs font-bold text-slate-900">{user.name}</p>
                                                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                                            </div>

                                            <MenuItem>
                                                {({ focus }) => (
                                                    <Link
                                                        to="/profile"
                                                        className={`mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                                                            focus ? "bg-indigo-50 text-indigo-700" : "text-slate-700"
                                                        }`}
                                                    >
                                                        <User className="h-3.5 w-3.5" />
                                                        Profile &amp; Verification
                                                    </Link>
                                                )}
                                            </MenuItem>

                                            <MenuItem>
                                                {({ focus }) => (
                                                    <button
                                                        type="button"
                                                        onClick={handleLogout}
                                                        className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                                                            focus ? "bg-red-50 text-red-700" : "text-red-600"
                                                        }`}
                                                    >
                                                        <LogOut className="h-3.5 w-3.5" />
                                                        Log Out
                                                    </button>
                                                )}
                                            </MenuItem>
                                        </MenuItems>
                                    </Transition>
                                </Menu>
                            </div>
                        </>
                    ) : (
                        <Link
                            to="/auth"
                            className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:from-indigo-700 hover:to-violet-700"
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
