import mongoose from "mongoose";
import { getCurrentTenantId, getTenantContext, isSuperAdminBypass } from "../context/tenantContext.js";

/**
 * Mongoose plugin that adds `tenantId` to every tenant-owned schema and
 * automatically enforces tenant isolation on reads, updates, deletes, counts,
 * and saves when running inside a tenant request/socket context.
 */
export function tenantPlugin(schema, options = {}) {
    if (!schema.path("tenantId")) {
        schema.add({
            tenantId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Tenant",
                index: true,
                default: null
            }
        });
    }

    // Stamp tenantId on save when inside a tenant context
    schema.pre("save", function () {
        if (!this.tenantId) {
            const tenantId = getCurrentTenantId();
            if (tenantId) {
                this.tenantId = tenantId;
            }
        }
    });

    function applyTenantFilter() {
        if (isSuperAdminBypass()) return;
        const queryOpts = this.getOptions ? this.getOptions() : {};
        if (queryOpts?.skipTenantFilter) return;

        const ctx = getTenantContext();
        const tenantId = ctx?.tenantId;
        if (!tenantId) return;

        const filter = this.getFilter ? this.getFilter() : {};
        if (filter && Object.prototype.hasOwnProperty.call(filter, "tenantId")) {
            return;
        }
        if (ctx?.isPublicDefault) {
            this.and([{ $or: [{ tenantId }, { tenantId: null }] }]);
        } else {
            this.where({ tenantId });
        }
    }

    const queryHooks = [
        "find",
        "findOne",
        "findOneAndUpdate",
        "findOneAndDelete",
        "updateOne",
        "updateMany",
        "deleteOne",
        "deleteMany",
        "countDocuments"
    ];

    for (const hook of queryHooks) {
        schema.pre(hook, applyTenantFilter);
    }

    if (!options.skipAggregateHook) {
        schema.pre("aggregate", function () {
            if (isSuperAdminBypass()) return;
            const opts = this.options || {};
            if (opts.skipTenantFilter) return;
            const ctx = getTenantContext();
            const tenantId = ctx?.tenantId;
            if (!tenantId) return;

            const tid = new mongoose.Types.ObjectId(tenantId.toString());
            const tenantMatch = ctx?.isPublicDefault
                ? { $or: [{ tenantId: tid }, { tenantId: null }] }
                : { tenantId: tid };

            const pipeline = this.pipeline();
            const first = pipeline[0];
            if (first && first.$geoNear) {
                first.$geoNear.query = {
                    ...(first.$geoNear.query || {}),
                    ...tenantMatch
                };
            } else {
                pipeline.unshift({
                    $match: tenantMatch
                });
            }
        });
    }
}
