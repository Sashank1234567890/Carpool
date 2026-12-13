import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors
} from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ArrowRight,
    CarFront,
    GripVertical,
    MapPin,
    Plus,
    PlusCircle,
    Power,
    Repeat,
    Route,
    Trash2,
    Users,
    Wallet
} from "lucide-react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { resolveLocationCoords } from "../utils/locations.js";
import { DateTimePicker } from "../components/DateTimePicker.jsx";
import { ImageUploader } from "../components/ImageUploader.jsx";
import { useAuth } from "../hooks/useAuth.jsx";
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Checkbox,
    EmptyState,
    ErrorState,
    Input,
    PageHeader,
    Select,
    Skeleton,
    StatCard,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    toast
} from "../components/ui/index.js";

function SortableStopoverRow({ item, onRemove }) {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: item.id });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
        >
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    aria-label={`Reorder ${item.name}`}
                    className="cursor-grab text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    {...attributes}
                    {...listeners}
                >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
            </div>
            <button
                type="button"
                aria-label={`Remove ${item.name}`}
                onClick={() => onRemove(item.id)}
                className="text-[var(--text-muted)] hover:text-[var(--danger)]"
            >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        </div>
    );
}

export function DriverPage() {
    const { user, refreshUser } = useAuth();
    const [verification, setVerification] = useState(null);
    const [trips, setTrips] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [publishing, setPublishing] = useState(false);

    const [stopoverInput, setStopoverInput] = useState("");
    const [stopovers, setStopovers] = useState([]);
    const [repeatDays, setRepeatDays] = useState(1);
    const [isMultiDate, setIsMultiDate] = useState(false);

    const [rideForm, setRideForm] = useState({
        pickupName: "IIT Delhi",
        destName: "IGI Airport T3",
        startsAt: new Date(Date.now() + 3600_000),
        endsAt: new Date(Date.now() + 7200_000),
        totalSeats: 4,
        luggageCapacity: 3,
        estimatedFare: 600,
        maxPickupDistance: 15,
        bookingMode: "APPROVAL",
        notes: ""
    });

    const [cabForm, setCabForm] = useState({
        vehicleNumber: "",
        vehicleModel: "",
        vehicleType: "SEDAN",
        color: "White",
        totalSeats: 4,
        luggageCapacity: 2,
        fare: 500,
        rcDocumentKey: ""
    });

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const [vRes, tRes, bRes] = await Promise.all([
                apiFetch("/api/drivers/me"),
                apiFetch("/api/trips/mine"),
                apiFetch("/api/bookings/mine")
            ]);
            setVerification(vRes.data);
            setTrips(tRes.data || []);
            setBookings(bRes.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const addStopover = () => {
        const clean = stopoverInput.trim();
        if (!clean || stopovers.length >= 5) return;
        setStopovers((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, name: clean }]);
        setStopoverInput("");
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setStopovers((items) => {
                const oldIndex = items.findIndex((i) => i.id === active.id);
                const newIndex = items.findIndex((i) => i.id === over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };

    const profile = verification?.profile;
    const vehicles = verification?.vehicles || [];
    const hasDriverPhoto = Boolean(user?.profilePhoto);
    const hasCarPhoto = vehicles.some((v) => v.photos?.length > 0);
    const hasRequiredPhotos = hasDriverPhoto && hasCarPhoto;

    const publishRide = async (e) => {
        e.preventDefault();
        if (!hasRequiredPhotos) {
            toast.error("Driver photo and at least one car photo are required before publishing a ride.");
            return;
        }
        setPublishing(true);
        try {
            const pickupCoords = resolveLocationCoords(rideForm.pickupName) || [77.1925, 28.5450];
            const destCoords = resolveLocationCoords(rideForm.destName) || [77.0880, 28.5562];
            const stopoverPoints = stopovers.map((s) => ({
                name: s.name,
                coordinates: resolveLocationCoords(s.name) || pickupCoords
            }));

            const basePayload = {
                pickup: { name: rideForm.pickupName, coordinates: pickupCoords },
                destination: { name: rideForm.destName, coordinates: destCoords },
                stopovers: stopoverPoints,
                startsAt: rideForm.startsAt.toISOString(),
                endsAt: rideForm.endsAt.toISOString(),
                totalSeats: Number(rideForm.totalSeats),
                luggageCapacity: Number(rideForm.luggageCapacity),
                estimatedFare: Number(rideForm.estimatedFare),
                maxPickupDistance: Number(rideForm.maxPickupDistance),
                bookingMode: rideForm.bookingMode,
                notes: rideForm.notes
            };

            if (isMultiDate && Number(repeatDays) > 1) {
                const dates = Array.from({ length: Math.min(10, Number(repeatDays)) }, (_, idx) => {
                    const d = new Date(rideForm.startsAt);
                    d.setDate(d.getDate() + idx);
                    return d.toISOString();
                });
                await apiFetch("/api/trips/multi-date", {
                    method: "POST",
                    body: JSON.stringify({ ...basePayload, dates })
                });
                toast.success(`Published ${dates.length} rides from ${rideForm.pickupName} to ${rideForm.destName}!`);
            } else {
                await apiFetch("/api/trips", {
                    method: "POST",
                    body: JSON.stringify(basePayload)
                });
                toast.success(`Ride published: ${rideForm.pickupName} → ${rideForm.destName}`);
            }

            setStopovers([]);
            await load();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setPublishing(false);
        }
    };

    const publishReturnRide = async (trip) => {
        try {
            const returnStart = new Date(new Date(trip.endsAt || trip.startsAt).getTime() + 3600_000);
            const returnEnd = new Date(returnStart.getTime() + 3600_000);
            await apiFetch(`/api/trips/${trip._id}/return-ride`, {
                method: "POST",
                body: JSON.stringify({
                    startsAt: returnStart.toISOString(),
                    endsAt: returnEnd.toISOString()
                })
            });
            toast.success("Return ride published!");
            await load();
        } catch (err) {
            toast.error(err.message);
        }
    };

    const cancelRide = async (tripId) => {
        try {
            await apiFetch(`/api/trips/${tripId}/cancel`, { method: "POST", body: JSON.stringify({}) });
            toast.success("Ride cancelled and members notified.");
            await load();
        } catch (err) {
            toast.error(err.message);
        }
    };

    const addVehicle = async (e) => {
        e.preventDefault();
        try {
            await apiFetch("/api/drivers/vehicles", {
                method: "POST",
                body: JSON.stringify({
                    ...cabForm,
                    totalSeats: Number(cabForm.totalSeats),
                    luggageCapacity: Number(cabForm.luggageCapacity),
                    fare: Number(cabForm.fare)
                })
            });
            toast.success("Vehicle submitted for admin approval.");
            await load();
        } catch (err) {
            toast.error(err.message);
        }
    };

    const toggleOnline = async (cab) => {
        const nextOnline = !cab.isOnline;
        const sendUpdate = async (coords) => {
            try {
                await apiFetch(`/api/drivers/vehicles/${cab._id}`, {
                    method: "PATCH",
                    body: JSON.stringify({
                        isOnline: nextOnline,
                        ...(coords ? { lng: coords.longitude, lat: coords.latitude } : {})
                    })
                });
                toast.success(nextOnline ? "Cab is now online." : "Cab is offline.");
                await load();
            } catch (err) {
                toast.error(err.message);
            }
        };

        if (nextOnline && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => sendUpdate(pos.coords),
                () => sendUpdate(null),
                { timeout: 5000 }
            );
        } else {
            await sendUpdate(null);
        }
    };

    const updateBooking = async (bookingId, status) => {
        try {
            await apiFetch(`/api/bookings/${bookingId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status })
            });
            toast.success(`Booking marked ${status}`);
            await load();
        } catch (err) {
            toast.error(err.message);
        }
    };

    if (loading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-10 w-56" />
                <div className="grid gap-4 sm:grid-cols-3">
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                </div>
                <Skeleton className="h-64" />
            </div>
        );
    }

    if (error) {
        return <ErrorState message={error} onRetry={load} />;
    }

    const completedEarnings = bookings
        .filter((b) => b.status === "COMPLETED")
        .reduce((acc, b) => acc + (b.estimatedFare || 0), 0);

    return (
        <div className="space-y-6">
            <PageHeader
                title="Driver Studio"
                description="Publish rides from Location A to Location B with stopovers, detour radius, and instant or approval booking."
                badge={
                    <Badge variant={profile?.verificationStatus === "APPROVED" ? "open" : "pending"}>
                        Licence: {profile?.verificationStatus || "PENDING"}
                    </Badge>
                }
            />

            <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label="Published A → B Rides" value={trips.length} icon={Route} />
                <StatCard label="Approved Vehicles" value={vehicles.filter((v) => v.verificationStatus === "APPROVED").length} icon={CarFront} />
                <StatCard label="Completed Earnings (est.)" value={`₹${completedEarnings}`} icon={Wallet} />
            </div>

            {!hasRequiredPhotos && (
                <Card className="border-[var(--warning)]/50 bg-[var(--warning-soft)]/30">
                    <CardHeader>
                        <CardTitle>Required: Driver Photo &amp; Car Photo</CardTitle>
                        <CardDescription>
                            Both your driver profile photo and a clear car photo (showing the number plate) are required before you can publish A → B rides or get approved.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-2">
                        {!hasDriverPhoto && (
                            <ImageUploader
                                endpoint="/api/media/profile-photo"
                                label="1. Upload Driver Profile Photo (Required)"
                                enableCrop
                                onUploaded={() => { refreshUser(); load(); }}
                            />
                        )}
                        {!hasCarPhoto && vehicles[0] && (
                            <ImageUploader
                                endpoint={`/api/media/cab-photo/${vehicles[0]._id}`}
                                label={`2. Upload Car Photo for ${vehicles[0].vehicleModel} (Required)`}
                                onUploaded={load}
                            />
                        )}
                    </CardContent>
                </Card>
            )}

            <Tabs defaultValue="publish">
                <TabsList>
                    <TabsTrigger value="publish">Publish A → B Ride</TabsTrigger>
                    <TabsTrigger value="vehicles">Vehicles & Photos</TabsTrigger>
                    <TabsTrigger value="bookings">Direct Bookings ({bookings.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="publish">
                    <div className="grid gap-6 lg:grid-cols-12">
                        <Card className="lg:col-span-6">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Route className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                                    Publish Route (Point A → Point B)
                                </CardTitle>
                                <CardDescription>Co-travellers along your route or within your detour radius can join.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={publishRide} className="space-y-4">
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <Input
                                            label="From (Location A)"
                                            required
                                            value={rideForm.pickupName}
                                            onChange={(e) => setRideForm({ ...rideForm, pickupName: e.target.value })}
                                        />
                                        <Input
                                            label="To (Location B)"
                                            required
                                            value={rideForm.destName}
                                            onChange={(e) => setRideForm({ ...rideForm, destName: e.target.value })}
                                        />
                                    </div>

                                    {/* Sortable Stopovers */}
                                    <div className="space-y-2">
                                        <div className="flex items-end gap-2">
                                            <Input
                                                label="Optional Stopovers (drag to reorder)"
                                                placeholder="e.g. Hauz Khas, Dhaula Kuan"
                                                value={stopoverInput}
                                                onChange={(e) => setStopoverInput(e.target.value)}
                                            />
                                            <Button type="button" variant="outline" size="md" onClick={addStopover}>
                                                <Plus className="h-4 w-4" aria-hidden="true" />
                                                Add
                                            </Button>
                                        </div>
                                        {stopovers.length > 0 && (
                                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                                <SortableContext items={stopovers.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                                                    <div className="space-y-1.5">
                                                        {stopovers.map((item) => (
                                                            <SortableStopoverRow
                                                                key={item.id}
                                                                item={item}
                                                                onRemove={(id) => setStopovers((prev) => prev.filter((x) => x.id !== id))}
                                                            />
                                                        ))}
                                                    </div>
                                                </SortableContext>
                                            </DndContext>
                                        )}
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <DateTimePicker
                                            id="dStart"
                                            label="Departure"
                                            value={rideForm.startsAt}
                                            onChange={(d) => setRideForm({ ...rideForm, startsAt: d })}
                                        />
                                        <DateTimePicker
                                            id="dEnd"
                                            label="Arrival"
                                            value={rideForm.endsAt}
                                            onChange={(d) => setRideForm({ ...rideForm, endsAt: d })}
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <Input
                                            label="Seats"
                                            type="number"
                                            min={2}
                                            max={12}
                                            value={rideForm.totalSeats}
                                            onChange={(e) => setRideForm({ ...rideForm, totalSeats: e.target.value })}
                                        />
                                        <Input
                                            label="Bags"
                                            type="number"
                                            min={0}
                                            max={20}
                                            value={rideForm.luggageCapacity}
                                            onChange={(e) => setRideForm({ ...rideForm, luggageCapacity: e.target.value })}
                                        />
                                        <Input
                                            label="Fare (₹)"
                                            type="number"
                                            min={0}
                                            value={rideForm.estimatedFare}
                                            onChange={(e) => setRideForm({ ...rideForm, estimatedFare: e.target.value })}
                                        />
                                        <Select
                                            label="Detour Max"
                                            value={rideForm.maxPickupDistance}
                                            onChange={(e) => setRideForm({ ...rideForm, maxPickupDistance: Number(e.target.value) })}
                                        >
                                            <option value={5}>5 km</option>
                                            <option value={10}>10 km</option>
                                            <option value={15}>15 km</option>
                                            <option value={20}>20 km</option>
                                            <option value={30}>30 km</option>
                                        </Select>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <Select
                                            label="Booking Mode"
                                            value={rideForm.bookingMode}
                                            onChange={(e) => setRideForm({ ...rideForm, bookingMode: e.target.value })}
                                        >
                                            <option value="APPROVAL">Request Mode (Review riders)</option>
                                            <option value="INSTANT">Instant Booking (Auto-confirm)</option>
                                        </Select>
                                        <Input
                                            label="Route Notes"
                                            placeholder="AC on, highway route"
                                            value={rideForm.notes}
                                            onChange={(e) => setRideForm({ ...rideForm, notes: e.target.value })}
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3 py-2.5">
                                        <Checkbox
                                            label="Publish across multiple consecutive days"
                                            checked={isMultiDate}
                                            onCheckedChange={(v) => setIsMultiDate(Boolean(v))}
                                        />
                                        {isMultiDate && (
                                            <div className="w-28">
                                                <Input
                                                    aria-label="Number of days"
                                                    type="number"
                                                    min={2}
                                                    max={10}
                                                    value={repeatDays}
                                                    onChange={(e) => setRepeatDays(e.target.value)}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <Button type="submit" className="w-full" loading={publishing}>
                                        Publish A → B Ride
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>

                        <Card className="lg:col-span-6">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Users className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                                    My Published Rides ({trips.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                {trips.length === 0 ? (
                                    <EmptyState
                                        title="No published rides yet"
                                        description="Publish your A → B route on the left so riders can book seats."
                                    />
                                ) : (
                                    <div className="space-y-3">
                                        {trips.map((t) => (
                                            <div key={t._id} className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-subtle)]/40 p-3.5 space-y-2">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                                                            <span>{t.pickup?.name}</span>
                                                            <ArrowRight className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                                                            <span>{t.destination?.name}</span>
                                                        </p>
                                                        {t.stopovers?.length > 0 && (
                                                            <p className="text-[11px] text-[var(--text-secondary)]">
                                                                Via: {t.stopovers.map((s) => s.name).join(" · ")}
                                                            </p>
                                                        )}
                                                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                                            {formatIST(t.startsAt)} · {t.availableSeats}/{t.totalSeats} seats left · ₹{t.estimatedFare}
                                                        </p>
                                                    </div>
                                                    <Badge variant={t.status === "OPEN" ? "open" : t.status === "FULL" ? "full" : "cancelled"}>
                                                        {t.status}
                                                    </Badge>
                                                </div>

                                                <div className="flex flex-wrap gap-2 pt-1">
                                                    <Link to={`/trips/${t._id}`}>
                                                        <Button size="sm">Manage & Chat</Button>
                                                    </Link>
                                                    {["OPEN", "FULL"].includes(t.status) && (
                                                        <>
                                                            <Button size="sm" variant="outline" onClick={() => publishReturnRide(t)}>
                                                                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                                                                Return Ride
                                                            </Button>
                                                            <Button size="sm" variant="danger" onClick={() => cancelRide(t._id)}>
                                                                Cancel
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="vehicles">
                    <div className="space-y-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>Driver Onboarding Checklist</CardTitle>
                                <CardDescription>Upload your profile photo and car photos (with visible plate) for verification.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid gap-3 sm:grid-cols-4">
                                    {[
                                        ["Profile Photo", user?.photoStatus || (user?.profilePhoto ? "PENDING" : "MISSING")],
                                        ["Licence", profile?.verificationStatus || "MISSING"],
                                        ["Vehicle Details", vehicles.length > 0 ? vehicles[0].verificationStatus : "MISSING"],
                                        ["Car Photos", vehicles.some((v) => v.photos?.length > 0) ? (vehicles[0].photoStatus || "PENDING") : "MISSING"]
                                    ].map(([label, st]) => (
                                        <div key={label} className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                                            <p className="text-xs font-semibold text-[var(--text-secondary)]">{label}</p>
                                            <div className="mt-1.5">
                                                <Badge variant={st === "APPROVED" ? "open" : st === "MISSING" || st === "REJECTED" ? "cancelled" : "pending"}>
                                                    {st}
                                                </Badge>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <ImageUploader
                                        endpoint="/api/media/profile-photo"
                                        label="Driver Profile Photo"
                                        enableCrop
                                        onUploaded={() => { refreshUser(); load(); }}
                                    />
                                    {vehicles[0] && (
                                        <ImageUploader
                                            endpoint={`/api/media/cab-photo/${vehicles[0]._id}`}
                                            label={`Car Photo (${vehicles[0].vehicleModel})`}
                                            onUploaded={load}
                                        />
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        {profile?.verificationStatus === "APPROVED" && (
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <CarFront className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                                        My Vehicles ({vehicles.length})
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        {vehicles.map((cab) => (
                                            <div key={cab._id} className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border)] p-3.5">
                                                <div>
                                                    <p className="text-sm font-bold text-[var(--text-primary)]">{cab.vehicleModel} ({cab.color || "Standard"})</p>
                                                    <p className="text-xs text-[var(--text-muted)]">{cab.vehicleNumber} · {cab.verificationStatus} · ₹{cab.fare}</p>
                                                </div>
                                                {cab.verificationStatus === "APPROVED" && (
                                                    <Button
                                                        size="sm"
                                                        variant={cab.isOnline ? "primary" : "outline"}
                                                        onClick={() => toggleOnline(cab)}
                                                    >
                                                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                                                        {cab.isOnline ? "Online" : "Go Online"}
                                                    </Button>
                                                )}
                                            </div>
                                        ))}
                                    </div>

                                    <form onSubmit={addVehicle} className="space-y-3 border-t border-[var(--border)] pt-4">
                                        <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
                                            <PlusCircle className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                                            Register Another Vehicle
                                        </p>
                                        <div className="grid gap-3 sm:grid-cols-3">
                                            <Input label="Vehicle Number" required value={cabForm.vehicleNumber} onChange={(e) => setCabForm({ ...cabForm, vehicleNumber: e.target.value })} />
                                            <Input label="Model" required placeholder="Swift Dzire" value={cabForm.vehicleModel} onChange={(e) => setCabForm({ ...cabForm, vehicleModel: e.target.value })} />
                                            <Input label="Color" value={cabForm.color} onChange={(e) => setCabForm({ ...cabForm, color: e.target.value })} />
                                        </div>
                                        <div className="grid gap-3 sm:grid-cols-4">
                                            <Select label="Type" value={cabForm.vehicleType} onChange={(e) => setCabForm({ ...cabForm, vehicleType: e.target.value })}>
                                                <option value="HATCHBACK">Hatchback</option>
                                                <option value="SEDAN">Sedan</option>
                                                <option value="SUV">SUV</option>
                                            </Select>
                                            <Input label="Seats" type="number" min={2} max={12} value={cabForm.totalSeats} onChange={(e) => setCabForm({ ...cabForm, totalSeats: e.target.value })} />
                                            <Input label="Base Fare (₹)" type="number" min={0} value={cabForm.fare} onChange={(e) => setCabForm({ ...cabForm, fare: e.target.value })} />
                                            <Input label="RC Key" required value={cabForm.rcDocumentKey} onChange={(e) => setCabForm({ ...cabForm, rcDocumentKey: e.target.value })} />
                                        </div>
                                        <Button type="submit" size="sm">Add Vehicle</Button>
                                    </form>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="bookings">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                                Direct Cab Bookings
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {bookings.length === 0 ? (
                                <EmptyState title="No direct bookings yet" description="Incoming private or shareable cab bookings will appear here." />
                            ) : (
                                <div className="space-y-3">
                                    {bookings.map((b) => (
                                        <div key={b._id} className="rounded-[var(--radius-card)] border border-[var(--border)] p-3.5 space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-sm font-bold text-[var(--text-primary)]">{b.pickup?.name} → {b.drop?.name}</p>
                                                <Badge variant={b.status === "COMPLETED" ? "open" : b.status === "CANCELLED" ? "cancelled" : "pending"}>
                                                    {b.status}
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-[var(--text-muted)]">{formatIST(b.startsAt)} · ₹{b.estimatedFare}</p>
                                            <div className="flex flex-wrap gap-2">
                                                {b.status === "REQUESTED" && (
                                                    <>
                                                        <Button size="sm" onClick={() => updateBooking(b._id, "ACCEPTED")}>Accept</Button>
                                                        <Button size="sm" variant="outline" onClick={() => updateBooking(b._id, "REJECTED")}>Reject</Button>
                                                    </>
                                                )}
                                                {b.status === "ACCEPTED" && (
                                                    <>
                                                        <Button size="sm" onClick={() => updateBooking(b._id, "ARRIVING")}>Mark Arriving</Button>
                                                        <Button size="sm" variant="danger" onClick={() => updateBooking(b._id, "CANCELLED")}>Cancel</Button>
                                                    </>
                                                )}
                                                {b.status === "ARRIVING" && (
                                                    <Button size="sm" onClick={() => updateBooking(b._id, "ONGOING")}>Start Ride</Button>
                                                )}
                                                {b.status === "ONGOING" && (
                                                    <Button size="sm" onClick={() => updateBooking(b._id, "COMPLETED")}>Complete</Button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
