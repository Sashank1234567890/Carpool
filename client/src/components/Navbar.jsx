import { Link, useNavigate } from "react-router";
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
                <Link to="/" className="flex items-center gap-2 font-bold text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded">
                    <span className="text-lg">CabPool</span>
                    {user?.isVerifiedStudent && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Student
                        </span>
                    )}
                </Link>

                <nav aria-label="Primary" className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                    {user ? (
                        <>
                            <Link to="/" className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100">Home</Link>
                            <Link to="/my-trips" className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100">My Trips</Link>
                            <Link to="/notifications" className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100">Alerts</Link>
                            {isDriver && (
                                <Link to="/driver" className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100">Driver</Link>
                            )}
                            {isAdmin && (
                                <Link to="/admin" className="rounded px-2 py-1 font-medium text-amber-700 hover:bg-amber-50">Admin</Link>
                            )}
                            <Link to="/profile" className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100">Profile</Link>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                Logout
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
