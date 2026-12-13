import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
    Home,
    Car,
    Bell,
    User,
    Shield,
    Building2,
    Crown,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
    Sun,
    Moon,
    Laptop,
    LogOut,
    PlusCircle
} from "lucide-react";
import { useAuth } from "../hooks/useAuth.jsx";
import { useUiStore } from "../store/uiStore.js";
import { setActiveTenantSlug } from "../api/client.js";
import {
    Avatar,
    Badge,
    Button,
    Dropdown,
    DropdownTrigger,
    DropdownContent,
    DropdownItem,
    Sheet,
    SheetTrigger,
    SheetContent,
    cn
} from "./ui/index.js";
import { CommandPalette } from "./CommandPalette.jsx";

export function AppShell({ children }) {
    const { user, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const theme = useUiStore((s) => s.theme);
    const setTheme = useUiStore((s) => s.setTheme);
    const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
    const toggleSidebar = useUiStore((s) => s.toggleSidebar);
    const setCommandOpen = useUiStore((s) => s.setCommandOpen);
    const activeTenant = useUiStore((s) => s.activeTenant);

    const isDriver = user?.roles?.includes("DRIVER");
    const isAdmin = user?.roles?.some((r) => ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"].includes(r));
    const isSuperAdmin = user?.roles?.includes("SUPER_ADMIN");

    const navItems = [
        { to: "/", label: "Discover", icon: Home },
        { to: "/my-trips", label: "My Trips", icon: Car },
        { to: "/notifications", label: "Alerts", icon: Bell },
        ...(isDriver ? [{ to: "/driver", label: "Driver Hub", icon: Car }] : []),
        ...(isAdmin ? [{ to: "/admin", label: "Moderation", icon: Shield }] : []),
        ...(isAdmin ? [{ to: "/tenant-admin", label: "Workspace", icon: Building2 }] : []),
        ...(isSuperAdmin ? [{ to: "/super-admin", label: "Platform", icon: Crown }] : []),
        { to: "/profile", label: "Profile", icon: User }
    ];

    const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Laptop;

    if (!user || location.pathname === "/auth" || location.pathname === "/onboard") {
        return (
            <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
                <header className="border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-sm">
                    <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
                        <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold text-[var(--text-primary)]">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] text-white text-sm">CP</span>
                            <span>{activeTenant?.name || "CabPool"}</span>
                        </Link>
                        <div className="flex items-center gap-2">
                            <Link to="/onboard">
                                <Button variant="ghost" size="sm">Create Workspace</Button>
                            </Link>
                            <Button
                                variant="outline"
                                size="icon"
                                aria-label="Toggle theme"
                                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                            >
                                <ThemeIcon className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </div>
                    </div>
                </header>
                <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
            <CommandPalette user={user} />

            {/* Desktop Sidebar */}
            <aside
                aria-label="Primary Sidebar"
                className={cn(
                    "hidden md:flex flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-all duration-150 shrink-0",
                    sidebarCollapsed ? "w-16" : "w-60"
                )}
            >
                <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-3">
                    <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
                        {activeTenant?.logoUrl ? (
                            <img src={activeTenant.logoUrl} alt={activeTenant.name} className="h-8 w-8 rounded-lg object-cover shrink-0" />
                        ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] font-display text-sm font-bold text-white">
                                CP
                            </span>
                        )}
                        {!sidebarCollapsed && (
                            <div className="truncate">
                                <p className="font-display text-sm font-bold leading-tight text-[var(--text-primary)] truncate">
                                    {activeTenant?.name || "CabPool"}
                                </p>
                                <p className="text-[10px] font-medium text-[var(--text-muted)] uppercase">
                                    {activeTenant?.plan || "PUBLIC"} WORKSPACE
                                </p>
                            </div>
                        )}
                    </Link>
                    <button
                        type="button"
                        onClick={toggleSidebar}
                        aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                    >
                        {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                    </button>
                </div>

                <nav className="flex-1 space-y-1 p-2" aria-label="Main navigation">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = location.pathname === item.to;
                        return (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={cn(
                                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                                    active
                                        ? "bg-[var(--primary-soft)] text-[var(--primary)] font-semibold"
                                        : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                                )}
                            >
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                            </Link>
                        );
                    })}
                </nav>

                {!sidebarCollapsed && (
                    <div className="border-t border-[var(--border)] p-3 space-y-2">
                        <Link to="/onboard">
                            <Button variant="outline" size="sm" className="w-full justify-start">
                                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                New Organization
                            </Button>
                        </Link>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            <Link to="/privacy" className="hover:underline">Privacy</Link>
                            <span>·</span>
                            <Link to="/terms" className="hover:underline">Terms</Link>
                        </div>
                    </div>
                )}
            </aside>

            {/* Main Content Column */}
            <div className="flex flex-1 flex-col min-w-0">
                {/* Top Bar */}
                <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)]/95 px-3 backdrop-blur-sm sm:px-6">
                    <div className="flex items-center gap-2">
                        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                            <SheetTrigger asChild>
                                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation menu">
                                    <Menu className="h-5 w-5" aria-hidden="true" />
                                </Button>
                            </SheetTrigger>
                            <SheetContent title={activeTenant?.name || "CabPool"} description="Quick navigation & workspace controls">
                                <div className="space-y-1">
                                    {navItems.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <Link
                                                key={item.to}
                                                to={item.to}
                                                onClick={() => setMobileMenuOpen(false)}
                                                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                                            >
                                                <Icon className="h-4 w-4" aria-hidden="true" />
                                                <span>{item.label}</span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            </SheetContent>
                        </Sheet>

                        <button
                            type="button"
                            onClick={() => setCommandOpen(true)}
                            className="hidden sm:inline-flex items-center gap-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                            <Search className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Search or jump to...</span>
                            <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold">
                                Ctrl K
                            </kbd>
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        {user.isVerifiedStudent && (
                            <Badge variant="verified" className="hidden sm:inline-flex">Student</Badge>
                        )}

                        {isSuperAdmin && (
                            <Dropdown>
                                <DropdownTrigger asChild>
                                    <Button variant="outline" size="sm" className="hidden sm:inline-flex">
                                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        {activeTenant?.slug || "public"}
                                    </Button>
                                </DropdownTrigger>
                                <DropdownContent>
                                    <DropdownItem onSelect={() => { setActiveTenantSlug(""); navigate("/"); }}>
                                        Public Workspace
                                    </DropdownItem>
                                    <DropdownItem onSelect={() => navigate("/super-admin")}>
                                        Manage All Tenants
                                    </DropdownItem>
                                </DropdownContent>
                            </Dropdown>
                        )}

                        <Link to="/notifications" aria-label="Notifications">
                            <Button variant="ghost" size="icon">
                                <Bell className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </Link>

                        <Dropdown>
                            <DropdownTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label="Theme switcher">
                                    <ThemeIcon className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            </DropdownTrigger>
                            <DropdownContent>
                                <DropdownItem onSelect={() => setTheme("light")}>
                                    <Sun className="h-3.5 w-3.5" /> Light
                                </DropdownItem>
                                <DropdownItem onSelect={() => setTheme("dark")}>
                                    <Moon className="h-3.5 w-3.5" /> Dark
                                </DropdownItem>
                                <DropdownItem onSelect={() => setTheme("system")}>
                                    <Laptop className="h-3.5 w-3.5" /> System
                                </DropdownItem>
                            </DropdownContent>
                        </Dropdown>

                        <Dropdown>
                            <DropdownTrigger asChild>
                                <button
                                    type="button"
                                    aria-label="Account menu"
                                    className="flex items-center gap-2 rounded-full p-1 hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                    <Avatar src={user.profilePhoto} name={user.name} size="sm" />
                                </button>
                            </DropdownTrigger>
                            <DropdownContent>
                                <div className="px-2.5 py-2 border-b border-[var(--border)] mb-1">
                                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">{user.name}</p>
                                    <p className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</p>
                                </div>
                                <DropdownItem onSelect={() => navigate("/profile")}>
                                    <User className="h-3.5 w-3.5" /> Profile & Privacy
                                </DropdownItem>
                                {isAdmin && (
                                    <DropdownItem onSelect={() => navigate("/tenant-admin")}>
                                        <Building2 className="h-3.5 w-3.5" /> Workspace Settings
                                    </DropdownItem>
                                )}
                                <DropdownItem destructive onSelect={logout}>
                                    <LogOut className="h-3.5 w-3.5" /> Sign out
                                </DropdownItem>
                            </DropdownContent>
                        </Dropdown>
                    </div>
                </header>

                <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 pb-24 sm:px-6 md:pb-8">
                    {children}
                </main>
            </div>

            {/* Mobile Bottom Navigation */}
            <nav
                aria-label="Mobile bottom navigation"
                className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border)] bg-[var(--surface)]/95 py-2 backdrop-blur-sm md:hidden"
            >
                {navItems.slice(0, 5).map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                        <Link
                            key={item.to}
                            to={item.to}
                            className={cn(
                                "flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium",
                                active ? "text-[var(--primary)] font-semibold" : "text-[var(--text-muted)]"
                            )}
                        >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            <span>{item.label}</span>
                        </Link>
                    );
                })}
            </nav>
        </div>
    );
}
