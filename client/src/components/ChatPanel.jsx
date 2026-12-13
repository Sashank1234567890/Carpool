import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useSocket } from "../hooks/useSocket.js";
import { formatIST } from "../utils/time.js";

export function ChatPanel({ tripId }) {
    const socket = useSocket();
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        apiFetch(`/api/chat/${tripId}`)
            .then((res) => setMessages(res.data?.items || []))
            .catch((err) => setError(err.message));

        socket.emit("trip:join-chat", { tripId });
        const onMsg = (msg) => {
            if (msg?.tripId === tripId) {
                setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
            }
        };
        socket.on("chat:message", onMsg);
        return () => {
            socket.off("chat:message", onMsg);
        };
    }, [tripId, socket]);

    const handleSend = async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        setError("");
        try {
            const res = await apiFetch(`/api/chat/${tripId}`, {
                method: "POST",
                body: JSON.stringify({ message: text.trim() })
            });
            setMessages((prev) => (prev.some((m) => m._id === res.data._id) ? prev : [...prev, res.data]));
            setText("");
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Trip Chat</h2>
            {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
            <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
                {messages.length === 0 ? (
                    <p className="text-xs text-slate-500">No messages yet. Say hello to your co-travellers!</p>
                ) : (
                    messages.map((m) => (
                        <div key={m._id} className="rounded-lg bg-white p-2 text-xs shadow-xs">
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                                <span className="font-semibold text-slate-800">{m.senderId?.name || "Member"}</span>
                                <span>{formatIST(m.createdAt)}</span>
                            </div>
                            <p className="mt-1 text-slate-800">{m.message}</p>
                        </div>
                    ))
                )}
            </div>
            <form onSubmit={handleSend} className="flex gap-2">
                <input
                    aria-label="Chat message"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                    Send
                </button>
            </form>
        </section>
    );
}
