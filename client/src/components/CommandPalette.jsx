import { useEffect } from "react";
import { useNavigate } from "react-router";
import { Command } from "cmdk";
import {
    Home,
    Search,
    Car,
    Bell,
    User,
    Shield,
    Building2,
    Crown,
    Sun,
    Moon,
    Laptop,
    PlusCircle
} from "lucide-react";
import { useUiStore } from "../store/uiStore.js";

export function CommandPalette({ user }) {
    const navigate = useNavigate();
    const open = useUiStore((s) => s.commandOpen);
    const setOpen = useUiStore((s) => s.setCommandOpen);
    const setTheme = useUiStore((s) => s.setTheme);

    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setOpen(!open);
            } else if (e.key === "Escape" && open) {
                setOpen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, setOpen]);

    if (!open) return null;

    const go = (path) => {
        setOpen(false);
        navigate(path);
    };

    const isAdmin = user?.roles?.some((r) => ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"].includes(r));
    const isSuperAdmin = user?.roles?.includes("SUPER_ADMIN");
    const isDriver = user?.roles?.includes("DRIVER");

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 pt-20 px-4 backdrop-blur-xs" onClick={() => setOpen(false)}>
            <div
                className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-elevated)]"
                onClick={(e) => e.stopPropagation()}
            >
                <Command label="Command Menu">
                    <div className="flex items-center border-b border-[var(--border)] px-3">
                        <Search className="mr-2 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                        <Command.Input
                            autoFocus
                            placeholder="Type a command or search..."
                            className="h-11 w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                        />
                    </div>
                    <Command.List className="max-h-72 overflow-y-auto p-2 text-xs">
                        <Command.Empty className="py-6 text-center text-[var(--text-muted)]">
                            No commands found.
                        </Command.Empty>

                        <Command.Group heading="Navigation" className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            <CommandItem icon={Home} label="Home & Search Rides" onSelect={() => go("/")} />
                            <CommandItem icon={Car} label="My Trips & Bookings" onSelect={() => go("/my-trips")} />
                            <CommandItem icon={Bell} label="Notifications" onSelect={() => go("/notifications")} />
                            <CommandItem icon={User} label="Profile & Data Rights" onSelect={() => go("/profile")} />
                            {isDriver && <CommandItem icon={Car} label="Driver Dashboard" onSelect={() => go("/driver")} />}
                            {isAdmin && <CommandItem icon={Shield} label="Verification & Reports Admin" onSelect={() => go("/admin")} />}
                            {isAdmin && <CommandItem icon={Building2} label="Workspace Admin & Billing" onSelect={() => go("/tenant-admin")} />}
                            {isSuperAdmin && <CommandItem icon={Crown} label="Super Admin Platform" onSelect={() => go("/super-admin")} />}
                            <CommandItem icon={PlusCircle} label="Onboard New Organization" onSelect={() => go("/onboard")} />
                        </Command.Group>

                        <Command.Group heading="Theme" className="mt-2 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            <CommandItem icon={Sun} label="Switch to Light Theme" onSelect={() => { setTheme("light"); setOpen(false); }} />
                            <CommandItem icon={Moon} label="Switch to Dark Theme" onSelect={() => { setTheme("dark"); setOpen(false); }} />
                            <CommandItem icon={Laptop} label="Follow System Theme" onSelect={() => { setTheme("system"); setOpen(false); }} />
                        </Command.Group>
                    </Command.List>
                </Command>
            </div>
        </div>
    );
}

function CommandItem({ icon: Icon, label, onSelect }) {
    return (
        <Command.Item
            onSelect={onSelect}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--primary-soft)] aria-selected:text-[var(--primary)]"
        >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
        </Command.Item>
    );
}
