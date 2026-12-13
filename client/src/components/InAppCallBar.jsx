import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneCall, PhoneOff } from "lucide-react";

/**
 * Private in-app WebRTC audio call over Socket.IO.
 * Connects accepted trip participants without exposing phone numbers.
 */
export function InAppCallBar({ socket, tripId, activeCall, onEnd }) {
    const [status, setStatus] = useState(activeCall?.incoming ? "Incoming private call..." : "Calling...");
    const [muted, setMuted] = useState(false);
    const [error, setError] = useState("");
    const pcRef = useRef(null);
    const streamRef = useRef(null);
    const audioRef = useRef(null);

    const cleanup = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        pcRef.current?.close();
        streamRef.current = null;
        pcRef.current = null;
    };

    const setupPeer = async (targetUserId) => {
        const pc = new RTCPeerConnection({
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
        });
        pcRef.current = pc;

        pc.onicecandidate = (e) => {
            if (e.candidate) {
                socket.emit("call:ice", { tripId, targetUserId, candidate: e.candidate });
            }
        };

        pc.ontrack = (e) => {
            if (audioRef.current) {
                audioRef.current.srcObject = e.streams[0];
            }
        };

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        return pc;
    };

    useEffect(() => {
        if (!activeCall) return;

        let cancelled = false;
        const targetId = activeCall.peerId;

        if (!activeCall.incoming) {
            (async () => {
                try {
                    const pc = await setupPeer(targetId);
                    if (cancelled) return;
                    const offer = await pc.createOffer();
                    await pc.setLocalDescription(offer);
                    socket.emit("call:offer", { tripId, targetUserId: targetId, offer }, (ack) => {
                        if (!ack?.ok) setError(ack?.message || "Could not start call");
                    });
                } catch {
                    setError("Microphone permission is required for in-app calling.");
                }
            })();
        }

        const onAnswer = async ({ fromUserId, answer }) => {
            if (fromUserId !== targetId || !pcRef.current) return;
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
            setStatus("Connected (Private Audio)");
        };

        const onIce = async ({ fromUserId, candidate }) => {
            if (fromUserId !== targetId || !pcRef.current || !candidate) return;
            await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        };

        const onRemoteEnd = ({ fromUserId }) => {
            if (fromUserId === targetId) {
                cleanup();
                onEnd();
            }
        };

        socket.on("call:answer", onAnswer);
        socket.on("call:ice", onIce);
        socket.on("call:end", onRemoteEnd);

        return () => {
            cancelled = true;
            socket.off("call:answer", onAnswer);
            socket.off("call:ice", onIce);
            socket.off("call:end", onRemoteEnd);
            cleanup();
        };
    }, [activeCall?.peerId, activeCall?.incoming, tripId, socket]);

    const acceptIncoming = async () => {
        try {
            const pc = await setupPeer(activeCall.peerId);
            await pc.setRemoteDescription(new RTCSessionDescription(activeCall.offer));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit("call:answer", { tripId, targetUserId: activeCall.peerId, answer });
            setStatus("Connected (Private Audio)");
        } catch {
            setError("Microphone permission is required to answer.");
        }
    };

    const toggleMute = () => {
        const next = !muted;
        streamRef.current?.getAudioTracks().forEach((t) => {
            t.enabled = !next;
        });
        setMuted(next);
    };

    const hangUp = () => {
        socket.emit("call:end", { tripId, targetUserId: activeCall.peerId });
        cleanup();
        onEnd();
    };

    if (!activeCall) return null;

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-3.5 shadow-sm">
            <audio ref={audioRef} autoPlay />
            <div>
                <p className="text-sm font-bold text-indigo-950">
                    {activeCall.peerName} — <span className="text-xs font-medium text-indigo-700">{error || status}</span>
                </p>
                <p className="text-[11px] text-indigo-600">Private in-app audio • Phone numbers stay hidden</p>
            </div>

            <div className="flex items-center gap-2">
                {activeCall.incoming && status.startsWith("Incoming") && (
                    <button
                        type="button"
                        onClick={acceptIncoming}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                        <PhoneCall className="h-3.5 w-3.5" />
                        Accept
                    </button>
                )}
                <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? "Unmute" : "Mute"}
                    className="rounded-xl border border-indigo-200 bg-white p-2 text-indigo-700 hover:bg-indigo-100"
                >
                    {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                    type="button"
                    onClick={hangUp}
                    className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                    <PhoneOff className="h-3.5 w-3.5" />
                    End
                </button>
            </div>
        </div>
    );
}
