/**
 * Splits an integer rupee fare across `memberCount` members.
 * Leftover rupees from integer division are distributed +1 to the first `remainder` members
 * so that the shares always sum to `totalFare` exactly.
 */
export function splitFare(totalFare, memberCount) {
    if (!Number.isInteger(totalFare) || totalFare < 0) {
        throw new Error("totalFare must be a non-negative integer");
    }
    if (!Number.isInteger(memberCount) || memberCount < 1) {
        throw new Error("memberCount must be a positive integer");
    }

    const base = Math.floor(totalFare / memberCount);
    const remainder = totalFare % memberCount;

    return Array.from({ length: memberCount }, (_, idx) => (
        idx < remainder ? base + 1 : base
    ));
}

export function splitFareByMemberIds(totalFare, memberIds) {
    if (!Array.isArray(memberIds) || memberIds.length === 0) {
        return { totalFare, shares: [], perPersonMin: totalFare, perPersonMax: totalFare };
    }

    const amounts = splitFare(totalFare, memberIds.length);
    const shares = memberIds.map((userId, index) => ({
        userId: userId.toString(),
        amount: amounts[index]
    }));

    return {
        totalFare,
        shares,
        perPersonMin: amounts[amounts.length - 1],
        perPersonMax: amounts[0]
    };
}

/**
 * Dynamic segment-based rupee split:
 * Weights each member by their route fraction (e.g. 0.5 for boarding halfway),
 * while guaranteeing integer shares that sum to `totalFare` exactly.
 */
export function splitFareWeighted(totalFare, weights) {
    if (!Number.isInteger(totalFare) || totalFare < 0) {
        throw new Error("totalFare must be a non-negative integer");
    }
    if (!Array.isArray(weights) || weights.length === 0) {
        return [];
    }

    const safeWeights = weights.map(w => Math.max(0.1, Number(w) || 1));
    const totalWeight = safeWeights.reduce((a, b) => a + b, 0);

    const shares = safeWeights.map(w => Math.floor((totalFare * w) / totalWeight));
    let remainder = totalFare - shares.reduce((a, b) => a + b, 0);

    let i = 0;
    while (remainder > 0) {
        shares[i % shares.length] += 1;
        remainder -= 1;
        i += 1;
    }

    return shares;
}
