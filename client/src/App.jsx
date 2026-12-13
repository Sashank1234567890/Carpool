import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Route, Routes, Navigate, useParams } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./hooks/useAuth.jsx";
import { AppShell } from "./components/AppShell.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { Skeleton, ToastProvider, TooltipProvider } from "./components/ui/index.js";
import { applyThemeToDom, useUiStore } from "./store/uiStore.js";
import { apiFetch, setActiveTenantSlug } from "./api/client.js";

const AuthPage = lazy(() => import("./pages/AuthPage.jsx").then((m) => ({ default: m.AuthPage })));
const HomePage = lazy(() => import("./pages/HomePage.jsx").then((m) => ({ default: m.HomePage })));
const SearchResultsPage = lazy(() => import("./pages/SearchResultsPage.jsx").then((m) => ({ default: m.SearchResultsPage })));
const TripDetailsPage = lazy(() => import("./pages/TripDetailsPage.jsx").then((m) => ({ default: m.TripDetailsPage })));
const MyTripsPage = lazy(() => import("./pages/MyTripsPage.jsx").then((m) => ({ default: m.MyTripsPage })));
const DriverPage = lazy(() => import("./pages/DriverPage.jsx").then((m) => ({ default: m.DriverPage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage.jsx").then((m) => ({ default: m.ProfilePage })));
const AdminPage = lazy(() => import("./pages/AdminPage.jsx").then((m) => ({ default: m.AdminPage })));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage.jsx").then((m) => ({ default: m.NotificationsPage })));
const CabDetailsPage = lazy(() => import("./pages/CabDetailsPage.jsx").then((m) => ({ default: m.CabDetailsPage })));
const OnboardTenantPage = lazy(() => import("./pages/OnboardTenantPage.jsx").then((m) => ({ default: m.OnboardTenantPage })));
const TenantAdminPage = lazy(() => import("./pages/TenantAdminPage.jsx").then((m) => ({ default: m.TenantAdminPage })));
const SuperAdminPage = lazy(() => import("./pages/SuperAdminPage.jsx").then((m) => ({ default: m.SuperAdminPage })));
const PrivacyPage = lazy(() => import("./pages/LegalPages.jsx").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/LegalPages.jsx").then((m) => ({ default: m.TermsPage })));

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            retry: 1
        }
    }
});

function TenantSlugPortal() {
    const { slug } = useParams();
    const setActiveTenant = useUiStore((s) => s.setActiveTenant);

    useEffect(() => {
        if (!slug) return;
        setActiveTenantSlug(slug);
        apiFetch(`/api/tenants/by-slug/${encodeURIComponent(slug)}`)
            .then((res) => setActiveTenant(res.data.tenant))
            .catch(() => {});
    }, [slug, setActiveTenant]);

    return <ProtectedRoute><HomePage /></ProtectedRoute>;
}

function BootstrapEffects() {
    const theme = useUiStore((s) => s.theme);
    const setActiveTenant = useUiStore((s) => s.setActiveTenant);

    useEffect(() => {
        applyThemeToDom(theme);
    }, [theme]);

    useEffect(() => {
        apiFetch("/api/tenants/current")
            .then((res) => setActiveTenant(res.data.tenant))
            .catch(() => {});
    }, [setActiveTenant]);

    return null;
}

function PageFallback() {
    return (
        <div className="space-y-4 py-4">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
        </div>
    );
}

export default function App() {
    return (
        <QueryClientProvider client={queryClient}>
            <TooltipProvider>
                <BrowserRouter>
                    <AuthProvider>
                        <BootstrapEffects />
                        <ToastProvider />
                        <AppShell>
                            <Suspense fallback={<PageFallback />}>
                                <Routes>
                                    <Route path="/auth" element={<AuthPage />} />
                                    <Route path="/onboard" element={<OnboardTenantPage />} />
                                    <Route path="/privacy" element={<PrivacyPage />} />
                                    <Route path="/terms" element={<TermsPage />} />
                                    <Route path="/t/:slug" element={<TenantSlugPortal />} />
                                    <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
                                    <Route path="/search" element={<ProtectedRoute><SearchResultsPage /></ProtectedRoute>} />
                                    <Route path="/cabs/:cabId" element={<ProtectedRoute><CabDetailsPage /></ProtectedRoute>} />
                                    <Route path="/trips/:tripId" element={<ProtectedRoute><TripDetailsPage /></ProtectedRoute>} />
                                    <Route path="/my-trips" element={<ProtectedRoute><MyTripsPage /></ProtectedRoute>} />
                                    <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
                                    <Route path="/driver" element={<ProtectedRoute requireRole="DRIVER"><DriverPage /></ProtectedRoute>} />
                                    <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                                    <Route path="/admin" element={<ProtectedRoute requireRole="ADMIN"><AdminPage /></ProtectedRoute>} />
                                    <Route path="/tenant-admin" element={<ProtectedRoute requireRole="ADMIN"><TenantAdminPage /></ProtectedRoute>} />
                                    <Route path="/super-admin" element={<ProtectedRoute requireRole="SUPER_ADMIN"><SuperAdminPage /></ProtectedRoute>} />
                                    <Route path="*" element={<Navigate to="/" replace />} />
                                </Routes>
                            </Suspense>
                        </AppShell>
                    </AuthProvider>
                </BrowserRouter>
            </TooltipProvider>
        </QueryClientProvider>
    );
}
