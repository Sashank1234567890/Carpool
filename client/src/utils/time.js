import { format } from "date-fns";

export function formatIST(utcDate) {
    if (!utcDate) return "";
    const d = new Date(utcDate);
    // Convert UTC timestamp to IST (+05:30) cleanly for display
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const utcMs = d.getTime() + d.getTimezoneOffset() * 60 * 1000;
    const istDate = new Date(utcMs + istOffsetMs);
    return `${format(istDate, "d MMM, h:mm a")} IST`;
}

export function toLocalDateTimeInput(date = new Date(Date.now() + 3600_000)) {
    return format(date, "yyyy-MM-dd'T'HH:mm");
}
