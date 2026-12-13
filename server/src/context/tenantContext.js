import { AsyncLocalStorage } from "node:async_hooks";

const tenantStorage = new AsyncLocalStorage();

export function runWithTenant(context, fn) {
    return tenantStorage.run(context, fn);
}

export function getTenantContext() {
    return tenantStorage.getStore() || null;
}

export function getCurrentTenantId() {
    const store = tenantStorage.getStore();
    return store?.tenantId || null;
}

export function isSuperAdminBypass() {
    const store = tenantStorage.getStore();
    return Boolean(store?.bypassTenantIsolation);
}
