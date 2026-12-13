import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

export function useSocket() {
    const socketRef = useRef(null);

    if (!socketRef.current) {
        socketRef.current = io("/", {
            withCredentials: true,
            autoConnect: false
        });
    }

    useEffect(() => {
        const socket = socketRef.current;
        socket.connect();
        return () => {
            socket.disconnect();
        };
    }, []);

    return socketRef.current;
}
