import { create } from "zustand";

function getInitialTheme() {
    if (typeof window === "undefined") return "system";
    return localStorage.getItem("cabpool_theme") || "system";
}

export function applyThemeToDom(theme) {
    if (typeof document === "undefined") return;
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
    const isDark = theme === "dark" || (theme === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
}

export function applyTenantBrandingToDom(tenant) {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (tenant?.brandColor?.primary) {
        root.style.setProperty("--primary", tenant.brandColor.primary);
        root.style.setProperty("--primary-hover", tenant.brandColor.primaryHover || tenant.brandColor.primary);
        root.style.setProperty("--primary-soft", tenant.brandColor.primarySoft || "#EEF2FF");
    } else {
        root.style.removeProperty("--primary");
        root.style.removeProperty("--primary-hover");
        root.style.removeProperty("--primary-soft");
    }
}

export const useUiStore = create((set) => ({
    theme: getInitialTheme(),
    sidebarCollapsed: false,
    commandOpen: false,
    campusMode: false,
    activeTenant: null,
    setTheme: (theme) => {
        if (typeof window !== "undefined") {
            localStorage.setItem("cabpool_theme", theme);
        }
        applyThemeToDom(theme);
        set({ theme });
    },
    toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    setCommandOpen: (commandOpen) => set({ commandOpen }),
    setCampusMode: (campusMode) => set({ campusMode }),
    setActiveTenant: (activeTenant) => {
        applyTenantBrandingToDom(activeTenant);
        set({ activeTenant });
    }
}));
