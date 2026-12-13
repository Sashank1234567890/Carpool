const CONCRETE_GENDERS = new Set(["MALE", "FEMALE", "OTHER"]);

export function computeOverlapMinutes(aStart, aEnd, bStart, bEnd) {
    const start = Math.max(new Date(aStart).getTime(), new Date(bStart).getTime());
    const end = Math.min(new Date(aEnd).getTime(), new Date(bEnd).getTime());
    if (end <= start) return 0;
    return Math.round((end - start) / 60000);
}

/**
 * Pure matching & ranking function (60% time overlap, 25% same pickup, 15% confirmed members).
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
    const blockedSet = new Set((query.blockedUserIds || []).map(id => id.toString()));

    const results = [];

    for (const trip of trips) {
        if (trip.status !== "OPEN") continue;

        const tStart = new Date(trip.startsAt);
        const tEnd = trip.endsAt ? new Date(trip.endsAt) : new Date(tStart.getTime() + 60 * 60000);
        if (tStart <= now) continue;

        const tripDest = (trip.destination?.name || "").trim().toLowerCase();
        if (destNeedle && !tripDest.includes(destNeedle)) continue;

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

        const overlapScore = Math.min(1, overlapMinutes / searchDurationMin);
        const tripPickup = (trip.pickup?.name || "").trim().toLowerCase();
        const samePickup = Boolean(pickupNeedle && tripPickup === pickupNeedle);
        const pickupScore = samePickup ? 1 : 0;

        const confirmedCount = Math.max(1, memberIdStrs.length || (trip.bookedSeats ?? 1));
        const totalSeats = Math.max(1, trip.totalSeats || 4);
        const memberScore = Math.min(1, confirmedCount / totalSeats);

        const score = Number((
            overlapScore * 0.60 +
            pickupScore * 0.25 +
            memberScore * 0.15
        ).toFixed(4));

        const reasons = [`${overlapMinutes} min overlap`];
        if (samePickup) reasons.push("same pickup");
        if (confirmedCount > 1) reasons.push(`${confirmedCount} members confirmed`);

        results.push({
            trip,
            score,
            overlapMinutes,
            samePickup,
            reason: reasons.join(", ")
        });
    }

    results.sort((a, b) => b.score - a.score || b.overlapMinutes - a.overlapMinutes);
    return results;
}
