import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { MessageSquare, PhoneCall } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { formatIST } from "../utils/time.js";
import { resolveLocationCoords } from "../utils/locations.js";
import { ErrorState, LoadingState } from "../components/StateViews.jsx";
import { CabMap } from "../components/CabMap.jsx";
import { ChatPanel } from "../components/ChatPanel.jsx";
import { InAppCallBar } from "../components/InAppCallBar.jsx";
import { useSocket } from "../hooks/useSocket.js";
import { useAuth } from "../hooks/useAuth.jsx";

export function TripDetailsPage() {
    const { tripId } = useParams();
    const { user } = useAuth();
    const socket = useSocket();
    const chatSectionRef = useRef(null);
    const [data, setData] = useState(null);
    const [liveCoords, setLiveCoords] = useState(null);
    const [activeCall, setActiveCall] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [msg, setMsg] = useState("");
    const [joinPickup, setJoinPickup] = useState("");
    const [joinDrop, setJoinDrop] = useState("");
    const [inquiries, setInquiries] = useState([]);
    const [inquiryText, setInquiryText] = useState("");
    const [replyRiderId, setReplyRiderId] = useState("");

    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const [res, inqRes] = await Promise.all([
                apiFetch(`/api/trips/${tripId}`),
                apiFetch(`/api/chat/${tripId}/inquiry`).catch(() => ({ data: { items: [] } }))
            ]);
            setData(res.data);
            setInquiries(inqRes?.data?.items || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const sendInquiry = async (e) => {
        e.preventDefault();
        if (!inquiryText.trim()) return;
        setError("");
        setMsg("");
        try {
            await apiFetch(`/api/chat/${tripId}/inquiry`, {
                method: "POST",
                body: JSON.stringify({
                    message: inquiryText.trim(),
                    ...(replyRiderId ? { riderId: replyRiderId } : {})
                })
            });
            setInquiryText("");
            setMsg("Message sent to driver!");
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const submitJoin = async () => {
        const customPickupCoords = resolveLocationCoords(joinPickup);
        const customDropCoords = resolveLocationCoords(joinDrop);
        await act(`/api/trips/${tripId}/join`, "Join request sent!", {
            customPickup: joinPickup.trim(),
            customDrop: joinDrop.trim(),
            ...(customPickupCoords ? { customPickupCoords } : {}),
            ...(customDropCoords ? { customDropCoords } : {})
        });
    };

    useEffect(() => {
        load();
    }, [tripId]);

    useEffect(() => {
        if (!data?.isMember || !data?.trip?.bookingId) return;

        apiFetch(`/api/bookings/${data.trip.bookingId}/location`)
            .then((res) => {
                if (res.data?.location?.coordinates) {
                    setLiveCoords(res.data.location.coordinates);
                }
            })
            .catch(() => {});

        socket.emit("trip:subscribe-location", { tripId });
        const onLocation = (payload) => {
            if (Array.isArray(payload?.coordinates)) {
                setLiveCoords(payload.coordinates);
            }
        };
        socket.on("cab:location", onLocation);
        return () => {
            socket.off("cab:location", onLocation);
        };
    }, [data?.isMember, data?.trip?.bookingId, tripId, socket]);

    useEffect(() => {
        if (!data?.isMember) return;
        const onOffer = ({ tripId: incomingTripId, fromUserId, fromName, offer }) => {
            if (incomingTripId === tripId) {
                setActiveCall({ peerId: fromUserId, peerName: fromName, offer, incoming: true });
            }
        };
        socket.on("call:offer", onOffer);
        return () => {
            socket.off("call:offer", onOffer);
        };
    }, [data?.isMember, tripId, socket]);

    const act = async (url, successText) => {
        setError("");
        setMsg("");
        try {
            await apiFetch(url, { method: "POST", body: JSON.stringify({}) });
            setMsg(successText);
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const blockMember = async (memberId) => {
        setError("");
        setMsg("");
        try {
            await apiFetch("/api/safety/block", {
                method: "POST",
                body: JSON.stringify({ blockedUserId: memberId })
            });
            setMsg("User blocked.");
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const reportMember = async (memberId) => {
        const description = window.prompt("Describe the safety issue:");
        if (!description || description.trim().length < 5) return;
        setError("");
        setMsg("");
        try {
            await apiFetch("/api/safety/report", {
                method: "POST",
                body: JSON.stringify({
                    reportedUserId: memberId,
                    tripId,
                    category: "INAPPROPRIATE_BEHAVIOUR",
                    description: description.trim()
                })
            });
            setMsg("Report submitted to admins.");
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <LoadingState label="Loading trip details..." />;
    if (error && !data) return <ErrorState message={error} onRetry={load} />;
    if (!data) return null;

    const { trip, isMember, isOwner, hasBlockedMember, members, fareSplit, requests } = data;

    return (
        <div className="space-y-4">
            {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</p>}
            {error && <ErrorState message={error} />}
            <InAppCallBar socket={socket} tripId={tripId} activeCall={activeCall} onEnd={() => setActiveCall(null)} />
            {hasBlockedMember && (
                <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-800">
                    Safety notice: A user you blocked (or who blocked you) is in this shared trip.
                </p>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <h1 className="text-lg font-bold text-slate-900">
                            {trip.pickup.name} → {trip.destination.name}
                        </h1>
                        <p className="text-xs text-slate-500">
                            {formatIST(trip.startsAt)} — {formatIST(trip.endsAt)}
                        </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {trip.status}
                    </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                    <div>
                        <p className="text-slate-500">Free Seats</p>
                        <p className="font-bold text-slate-900">{trip.availableSeats} / {trip.totalSeats}</p>
                    </div>
                    <div>
                        <p className="text-slate-500">Free Bags</p>
                        <p className="font-bold text-slate-900">{trip.availableLuggage}</p>
                    </div>
                    <div>
                        <p className="text-slate-500">Total Fare</p>
                        <p className="font-bold text-indigo-700">₹{trip.estimatedFare}</p>
                    </div>
                </div>

                {trip.notes && <p className="mt-3 text-xs text-slate-600">{trip.notes}</p>}

                <div className="mt-4 space-y-3">
                    {!isMember && trip.status === "OPEN" && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                            <p className="text-xs font-semibold text-slate-700">Your Pickup &amp; Drop (must be along {trip.pickup?.name} → {trip.destination?.name})</p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <input
                                    placeholder={`Pickup (default: ${trip.pickup?.name})`}
                                    value={joinPickup}
                                    onChange={(e) => setJoinPickup(e.target.value)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                />
                                <input
                                    placeholder={`Drop (default: ${trip.destination?.name})`}
                                    value={joinDrop}
                                    onChange={(e) => setJoinDrop(e.target.value)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={submitJoin}
                                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                                Request to Join / Book
                            </button>
                        </div>
                    )}
                    {isMember && !isOwner && (
                        <button
                            type="button"
                            onClick={() => act(`/api/trips/${trip.id}/leave`, "You left the trip.")}
                            className="rounded-lg border border-red-300 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                            Leave Trip
                        </button>
                    )}
                    {isOwner && ["OPEN", "FULL"].includes(trip.status) && (
                        <button
                            type="button"
                            onClick={() => act(`/api/trips/${trip.id}/cancel`, "Trip cancelled.")}
                            className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                        >
                            Cancel Trip
                        </button>
                    )}
                </div>
            </section>

            {/* Pre-booking communication (no booking required) */}
            {["OPEN", "FULL"].includes(trip.status) && (
                <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <MessageSquare className="h-4 w-4 text-indigo-600" />
                        Ask Driver Before Booking (No Booking Required)
                    </h2>
                    {inquiries.length > 0 && (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto rounded-xl bg-slate-50 p-3 text-xs">
                            {inquiries.map((q) => (
                                <div key={q._id} className="flex items-start justify-between gap-2">
                                    <p>
                                        <span className="font-semibold text-slate-900">{q.senderId?.name || "User"}: </span>
                                        <span className="text-slate-700">{q.message}</span>
                                    </p>
                                    {isOwner && q.inquiryRiderId?._id && q.senderId?._id !== user?.id && (
                                        <button
                                            type="button"
                                            onClick={() => setReplyRiderId(q.inquiryRiderId._id)}
                                            className="shrink-0 text-[11px] font-semibold text-indigo-600 hover:underline"
                                        >
                                            Reply
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                    <form onSubmit={sendInquiry} className="flex gap-2">
                        <input
                            placeholder={isOwner ? "Reply to rider's question (click Reply above)..." : "Ask if driver can pick you up from your sector..."}
                            value={inquiryText}
                            onChange={(e) => setInquiryText(e.target.value)}
                            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        />
                        <button type="submit" className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                            Send Question
                        </button>
                    </form>
                </section>
            )}

            {trip.pickup?.location?.coordinates && trip.destination?.location?.coordinates && (
                <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-2">
                    <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        {isMember && trip.bookingId && liveCoords ? "Live Cab Location & Route" : "Route Overview"}
                    </h2>
                    <CabMap
                        center={liveCoords || trip.pickup.location.coordinates}
                        route={[trip.pickup.location.coordinates, trip.destination.location.coordinates]}
                        markers={[
                            { coordinates: trip.pickup.location.coordinates, label: `Start: ${trip.pickup.name}`, exact: false },
                            { coordinates: trip.destination.location.coordinates, label: `End: ${trip.destination.name}`, exact: false },
                            ...(isMember && liveCoords ? [{ coordinates: liveCoords, label: "Cab (Live)", exact: true }] : [])
                        ]}
                        height="220px"
                    />
                </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-sm font-bold text-slate-900">Members & Fare Split</h2>
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                    {members.map((m) => {
                        const share = fareSplit?.shares?.find((s) => s.userId === m.id)?.amount;
                        return (
                            <li key={m.id} className="flex items-center justify-between py-2.5">
                                <div className="flex items-center gap-2.5">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                                        {(m.name || "U").slice(0, 2).toUpperCase()}
                                    </span>
                                    <div>
                                        <span className="font-semibold text-slate-800">{m.name}</span>
                                        {m.isVerifiedStudent && (
                                            <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                                Student
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-slate-900">₹{share ?? trip.estimatedFare}</span>
                                    {isMember && m.id !== user?.id && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => setActiveCall({ peerId: m.id, peerName: m.name, incoming: false })}
                                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                            >
                                                <PhoneCall className="h-3 w-3" />
                                                Call
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => chatSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
                                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                                            >
                                                <MessageSquare className="h-3 w-3" />
                                                Message
                                            </button>
                                        </>
                                    )}
                                    {m.id !== user?.id && (
                                        <>
                                            <button type="button" onClick={() => blockMember(m.id)} className="text-[11px] text-slate-500 hover:text-red-600">Block</button>
                                            <button type="button" onClick={() => reportMember(m.id)} className="text-[11px] text-slate-500 hover:text-amber-600">Report</button>
                                        </>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </section>

            {isMember && (
                <div ref={chatSectionRef}>
                    <ChatPanel tripId={trip.id} />
                </div>
            )}

            {isOwner && requests.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h2 className="text-sm font-bold text-slate-900">Join Requests</h2>
                    <ul className="mt-2 divide-y divide-slate-100 text-sm">
                        {requests.map((req) => (
                            <li key={req._id} className="flex items-center justify-between py-2">
                                <div>
                                    <p className="font-medium text-slate-800">{req.userId?.name || "Rider"}</p>
                                    <p className="text-xs text-slate-500">{req.bags} bags • {req.status}</p>
                                    {req.customPickup && (
                                        <p className="text-xs font-medium text-indigo-700">Pickup: {req.customPickup}</p>
                                    )}
                                    {req.message && (
                                        <p className="text-xs italic text-slate-600">“{req.message}”</p>
                                    )}
                                </div>
                                {req.status === "PENDING" && (
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => act(`/api/requests/${req._id}/accept`, "Request accepted!")}
                                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                                        >
                                            Accept
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => act(`/api/requests/${req._id}/reject`, "Request rejected.")}
                                            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                        >
                                            Reject
                                        </button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
