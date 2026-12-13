const CONCRETE_GENDERS = new Set(["MALE", "FEMALE", "OTHER"]);
const EARTH_RADIUS_KM = 6371;

export function toRadians(deg) {
    return (deg * Math.PI) / 180;
}

export function haversineKm([lng1, lat1], [lng2, lat2]) {
    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Computes shortest distance (km) from point P to route segment A -> B,
 * and normalized projection parameter t in [0, 1] (0 = at A, 1 = at B, 0..1 = in-between).
 */
export function distanceToSegmentKm(p, a, b) {
    const refLat = toRadians((a[1] + b[1]) / 2);
    const kx = 111.32 * Math.cos(refLat);
    const ky = 110.574;

    const ax = a[0] * kx;
    const ay = a[1] * ky;
    const bx = b[0] * kx;
    const by = b[1] * ky;
    const px = p[0] * kx;
    const py = p[1] * ky;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 1e-9) {
        t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    }

    const projX = ax + t * dx;
    const projY = ay + t * dy;
    const distanceKm = Math.hypot(px - projX, py - projY);

    return { distanceKm: Number(distanceKm.toFixed(2)), t: Number(t.toFixed(3)) };
}

/**
 * Computes shortest distance (km) from point P to a multi-waypoint route polyline
 * [A, ...stopovers, B], returning min distanceKm and normalized progress in [0, 1].
 */
export function distanceToRoutePolylineKm(point, waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length < 2) {
        return { distanceKm: Infinity, t: 0 };
    }
    let best = { distanceKm: Infinity, t: 0 };
    const totalSegments = waypoints.length - 1;
    for (let i = 0; i < totalSegments; i++) {
        const seg = distanceToSegmentKm(point, waypoints[i], waypoints[i + 1]);
        if (seg.distanceKm < best.distanceKm) {
            best = {
                distanceKm: seg.distanceKm,
                t: Number(((i + seg.t) / totalSegments).toFixed(3))
            };
        }
    }
    return best;
}

export function getTripWaypoints(trip) {
    const pts = [];
    const p = trip.pickup?.location?.coordinates;
    if (Array.isArray(p) && p.length === 2) pts.push(p);
    for (const s of trip.stopovers || []) {
        const sc = s?.location?.coordinates;
        if (Array.isArray(sc) && sc.length === 2) pts.push(sc);
    }
    const d = trip.destination?.location?.coordinates;
    if (Array.isArray(d) && d.length === 2) pts.push(d);
    return pts;
}

/**
 * Validates that a rider's requested pickup & drop lie along the driver's A -> B route corridor
 * within maxPickupDistance (default 20 km) and in forward order.
 */
export function validateRouteForJoin(trip, { customPickup = "", customDrop = "", customPickupCoords = null, customDropCoords = null } = {}) {
    const waypoints = getTripWaypoints(trip);
    const maxRadiusKm = trip.maxPickupDistance || 20;

    if (waypoints.length >= 2) {
        let pickupT = 0;
        if (Array.isArray(customPickupCoords) && customPickupCoords.length === 2) {
            const pRes = distanceToRoutePolylineKm(customPickupCoords, waypoints);
            if (pRes.distanceKm > maxRadiusKm) {
                return {
                    ok: false,
                    reason: `Pickup "${customPickup || "selected location"}" is ${pRes.distanceKm} km away from the route (max ${maxRadiusKm} km).`
                };
            }
            pickupT = pRes.t;
        }

        if (Array.isArray(customDropCoords) && customDropCoords.length === 2) {
            const dRes = distanceToRoutePolylineKm(customDropCoords, waypoints);
            if (dRes.distanceKm > maxRadiusKm) {
                return {
                    ok: false,
                    reason: `Cannot book this ride: "${customDrop || "destination"}" is ${dRes.distanceKm} km away and not on the route (${trip.pickup?.name} → ${trip.destination?.name}).`
                };
            }
            if (dRes.t + 0.05 < pickupT) {
                return {
                    ok: false,
                    reason: `Cannot book this ride: destination must be further along the route (${trip.pickup?.name} → ${trip.destination?.name}) than your pickup.`
                };
            }
        }
    }

    if (customDrop && (!Array.isArray(customDropCoords) || customDropCoords.length !== 2)) {
        const dropNeedle = customDrop.trim().toLowerCase();
        const routeNames = [
            trip.destination?.name,
            ...(trip.stopovers || []).map((s) => s.name)
        ]
            .filter(Boolean)
            .map((n) => n.toLowerCase());

        if (routeNames.length > 0 && !routeNames.some((n) => n.includes(dropNeedle) || dropNeedle.includes(n))) {
            return {
                ok: false,
                reason: `Cannot book this ride: "${customDrop}" is not on the driver's route (${trip.pickup?.name} → ${trip.destination?.name}).`
            };
        }
    }

    return { ok: true };
}

export function computeOverlapMinutes(aStart, aEnd, bStart, bEnd) {
    const start = Math.max(new Date(aStart).getTime(), new Date(bStart).getTime());
    const end = Math.min(new Date(aEnd).getTime(), new Date(bEnd).getTime());
    if (end <= start) return 0;
    return Math.round((end - start) / 60000);
}

/**
 * Pure matching & ranking function:
 * - Filters by open/future, seats/luggage, blocks, student-only, gender, and time overlap
 * - When coordinates are provided, enforces radius (default 30 km) and supports in-between corridor pickups
 * - Ranks by time overlap (60%), pickup/corridor proximity (25%), and confirmed members (15%)
 */
export function matchTrips(trips, query) {
    const now = query.now ? new Date(query.now) : new Date();
    const qStart = new Date(query.startsAt);
    const qEnd = new Date(query.endsAt);
    const searchDurationMin = Math.max(1, Math.round((qEnd.getTime() - qStart.getTime()) / 60000));
    const destNeedle = (query.destination || "").trim().toLowerCase();
    const pickupNeedle = (query.pickup || "").trim().toLowerCase();
    const seatsNeeded = query.seatsNeeded ?? 1;
    const bagsNeeded = query.bagsNeeded ?? 0;
    const maxRadiusKm = query.maxRadiusKm ?? 30;
    const blockedSet = new Set((query.blockedUserIds || []).map(id => id.toString()));

    const hasPickupCoords = Array.isArray(query.pickupCoords) && query.pickupCoords.length === 2;
    const hasDestCoords = Array.isArray(query.destCoords) && query.destCoords.length === 2;

    const results = [];

    for (const trip of trips) {
        if (trip.status !== "OPEN") continue;

        const tStart = new Date(trip.startsAt);
        const tEnd = trip.endsAt ? new Date(trip.endsAt) : new Date(tStart.getTime() + 60 * 60000);
        if (tStart <= now) continue;

        if ((trip.availableSeats ?? 0) < seatsNeeded) continue;
        if ((trip.availableLuggage ?? 0) < bagsNeeded) continue;

        const ownerIdStr = (trip.ownerId?._id || trip.ownerId)?.toString();
        if (ownerIdStr && blockedSet.has(ownerIdStr)) continue;
        const memberIdStrs = (trip.memberIds || []).map(id => (id?._id || id).toString());
        if (memberIdStrs.some(id => blockedSet.has(id))) continue;

        if (trip.studentsOnly && !query.searcherIsStudent) continue;
        if (query.studentsOnly && !trip.studentsOnly && !trip.ownerIsVerifiedStudent) continue;

        if (trip.sameGenderOnly && CONCRETE_GENDERS.has(trip.ownerGender)) {
            if (query.searcherGender !== trip.ownerGender) continue;
        }

        const overlapMinutes = computeOverlapMinutes(tStart, tEnd, qStart, qEnd);
        if (overlapMinutes <= 0) continue;

        const waypoints = getTripWaypoints(trip);
        const tripHasCoords = waypoints.length >= 2;

        let pickupDistanceKm = null;
        let isInBetween = false;
        let segmentFraction = 1;

        if (hasPickupCoords && tripHasCoords) {
            const seg = distanceToRoutePolylineKm(query.pickupCoords, waypoints);
            pickupDistanceKm = seg.distanceKm;
            if (pickupDistanceKm > maxRadiusKm) continue;
            isInBetween = seg.t > 0.05 && seg.t < 0.95;

            if (hasDestCoords) {
                const destSeg = distanceToRoutePolylineKm(query.destCoords, waypoints);
                if (destSeg.distanceKm > maxRadiusKm || destSeg.t + 0.05 < seg.t) continue;
                segmentFraction = Math.max(0.25, Math.min(1, Number((destSeg.t - seg.t).toFixed(2)) || 1));
            } else {
                segmentFraction = Math.max(0.25, Number((1 - seg.t).toFixed(2)));
            }
        } else if (hasDestCoords && tripHasCoords) {
            const destSeg = distanceToRoutePolylineKm(query.destCoords, waypoints);
            if (destSeg.distanceKm > maxRadiusKm) continue;
        } else {
            // Fallback text match against destination OR any stopover when coordinates aren't supplied
            const routeStopNames = [
                trip.destination?.name,
                ...(trip.stopovers || []).map((s) => s?.name)
            ]
                .filter(Boolean)
                .map((n) => n.trim().toLowerCase());
            if (
                destNeedle &&
                !routeStopNames.some((n) => n.includes(destNeedle) || destNeedle.includes(n))
            ) {
                continue;
            }
        }

        const overlapScore = Math.min(1, overlapMinutes / searchDurationMin);
        const tripPickup = (trip.pickup?.name || "").trim().toLowerCase();
        const samePickup = Boolean(pickupNeedle && tripPickup === pickupNeedle);

        let pickupScore = samePickup ? 1 : 0;
        if (pickupDistanceKm !== null) {
            pickupScore = Math.max(0, 1 - pickupDistanceKm / maxRadiusKm);
        }

        const confirmedCount = Math.max(1, memberIdStrs.length || (trip.bookedSeats ?? 1));
        const totalSeats = Math.max(1, trip.totalSeats || 4);
        const memberScore = Math.min(1, confirmedCount / totalSeats);

        const isStudentRide = Boolean(trip.studentsOnly || trip.ownerIsVerifiedStudent);
        const isStudentHighlight = Boolean(query.searcherIsStudent && isStudentRide);
        const studentBoost = isStudentHighlight ? 0.20 : 0;

        const score = Number((
            overlapScore * 0.60 +
            pickupScore * 0.25 +
            memberScore * 0.15 +
            studentBoost
        ).toFixed(4));

        const reasons = [`${overlapMinutes} min overlap`];
        if (samePickup) {
            reasons.push("same pickup");
        } else if (pickupDistanceKm !== null) {
            reasons.push(isInBetween ? `${pickupDistanceKm} km from route (in-between)` : `${pickupDistanceKm} km from pickup`);
        }
        if (isStudentHighlight) reasons.push("verified student ride");
        if (confirmedCount > 1) reasons.push(`${confirmedCount} members confirmed`);

        results.push({
            trip,
            score,
            overlapMinutes,
            samePickup,
            pickupDistanceKm,
            isInBetween,
            isStudentHighlight,
            segmentFraction,
            reason: reasons.join(", ")
        });
    }

    results.sort((a, b) => b.score - a.score || b.overlapMinutes - a.overlapMinutes);
    return results;
}
