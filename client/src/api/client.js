function getCookie(name) {
    const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
    return match ? decodeURIComponent(match[2]) : null;
}

export async function apiFetch(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        let csrf = getCookie("cabpool_csrf");
        if (!csrf) {
            const csrfRes = await fetch("/api/auth/csrf-token", { credentials: "include" });
            if (csrfRes.ok) {
                const csrfData = await csrfRes.json();
                csrf = csrfData.csrfToken;
            }
        }
        if (csrf) {
            headers["x-csrf-token"] = csrf;
        }
    }

    const res = await fetch(path, {
        ...options,
        method,
        headers,
        credentials: "include"
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const message = data?.errors?.[0]?.message
            || data?.message
            || (res.status >= 500 ? "Backend server unreachable on port 5000." : "Request failed");
        const err = new Error(message);
        err.status = res.status;
        err.data = data;
        throw err;
    }
    return data;
}
