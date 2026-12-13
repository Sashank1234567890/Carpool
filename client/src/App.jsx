import { BrowserRouter, Route, Routes, Navigate } from "react-router";
import { AuthProvider } from "./hooks/useAuth.jsx";
import { Navbar } from "./components/Navbar.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { AuthPage } from "./pages/AuthPage.jsx";
import { HomePage } from "./pages/HomePage.jsx";
import { SearchResultsPage } from "./pages/SearchResultsPage.jsx";
import { TripDetailsPage } from "./pages/TripDetailsPage.jsx";
import { MyTripsPage } from "./pages/MyTripsPage.jsx";
import { DriverPage } from "./pages/DriverPage.jsx";
import { ProfilePage } from "./pages/ProfilePage.jsx";
import { AdminPage } from "./pages/AdminPage.jsx";
import { NotificationsPage } from "./pages/NotificationsPage.jsx";
import { CabDetailsPage } from "./pages/CabDetailsPage.jsx";

export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <div className="min-h-screen bg-slate-50 pb-20 sm:pb-6">
                    <Navbar />
                    <main className="mx-auto max-w-6xl px-3 py-3 sm:px-5 sm:py-4">
                        <Routes>
                            <Route path="/auth" element={<AuthPage />} />
                            <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
                            <Route path="/search" element={<ProtectedRoute><SearchResultsPage /></ProtectedRoute>} />
                            <Route path="/cabs/:cabId" element={<ProtectedRoute><CabDetailsPage /></ProtectedRoute>} />
                            <Route path="/trips/:tripId" element={<ProtectedRoute><TripDetailsPage /></ProtectedRoute>} />
                            <Route path="/my-trips" element={<ProtectedRoute><MyTripsPage /></ProtectedRoute>} />
                            <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
                            <Route path="/driver" element={<ProtectedRoute requireRole="DRIVER"><DriverPage /></ProtectedRoute>} />
                            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                            <Route path="/admin" element={<ProtectedRoute requireRole="ADMIN"><AdminPage /></ProtectedRoute>} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </main>
                </div>
            </AuthProvider>
        </BrowserRouter>
    );
}
