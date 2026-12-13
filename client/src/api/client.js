let activeTenantSlug = "";

export function setActiveTenantSlug(slug = "") {
    activeTenantSlug = (slug || "").trim().toLowerCase();
}

export function getActiveTenantSlug() {
    return activeTenantSlug;
}

function getCookie(name) {
    const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
    return match ? decodeURIComponent(match[2]) : null;
}

export async function apiFetch(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = {
        "Content-Type": "application/json",
        ...(activeTenantSlug ? { "x-tenant-slug": activeTenantSlug } : {}),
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

export async function apiUpload(path, file, extraFields = {}, onProgress) {
    let csrf = getCookie("cabpool_csrf");
    if (!csrf) {
        const csrfRes = await fetch("/api/auth/csrf-token", { credentials: "include" });
        if (csrfRes.ok) {
            const csrfData = await csrfRes.json();
            csrf = csrfData.csrfToken;
        }
    }

    const formData = new FormData();
    formData.append("image", file);
    for (const [k, v] of Object.entries(extraFields)) {
        formData.append(k, String(v));
    }

    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", path);
        xhr.withCredentials = true;
        if (csrf) xhr.setRequestHeader("x-csrf-token", csrf);
        if (activeTenantSlug) xhr.setRequestHeader("x-tenant-slug", activeTenantSlug);

        if (onProgress) {
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable) {
                    onProgress(Math.round((e.loaded / e.total) * 100));
                }
            };
        }

        xhr.onload = () => {
            try {
                const parsed = JSON.parse(xhr.responseText || "{}");
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(parsed);
                } else {
                    reject(new Error(parsed?.message || "Upload failed"));
                }
            } catch {
                reject(new Error("Upload failed"));
            }
        };

        xhr.onerror = () => reject(new Error("Network error during upload"));
        xhr.send(formData);
    });
}
