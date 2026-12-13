export function formatIST(utcDate) {
    if (!utcDate) return "";
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
        hour12: true
    }).format(new Date(utcDate)) + " IST";
}

export function toLocalDateTimeInput(date = new Date(Date.now() + 3600_000)) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
