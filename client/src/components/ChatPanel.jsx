import { useEffect, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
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
        <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MessageSquare className="h-4 w-4 text-indigo-600" />
                Trip Chat
            </h2>
            {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3">
                {messages.length === 0 ? (
                    <p className="text-xs text-slate-500">No messages yet. Coordinate pickup with your co-travellers!</p>
                ) : (
                    messages.map((m) => (
                        <div key={m._id} className="rounded-xl border border-slate-100 bg-white p-2.5 text-xs shadow-2xs">
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                                <span className="font-bold text-slate-800">{m.senderId?.name || "Member"}</span>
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
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
                <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                    <Send className="h-3.5 w-3.5" />
                    Send
                </button>
            </form>
        </section>
    );
}
