import { describe, it, expect } from "vitest";
import { splitFare, splitFareByMemberIds, splitFareWeighted } from "../src/services/fare.service.js";
import { matchTrips } from "../src/services/matching.service.js";

describe("Fare splitting (pure)", () => {
    it("distributes leftover rupees so shares always add up to totalFare", () => {
        const cases = [
            [100, 3, [34, 33, 33]],
            [101, 4, [26, 25, 25, 25]],
            [500, 2, [250, 250]],
            [0, 3, [0, 0, 0]],
            [7, 5, [2, 2, 1, 1, 1]]
        ];
        for (const [total, count, expected] of cases) {
            const shares = splitFare(total, count);
            expect(shares).toEqual(expected);
            expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
        }
    });

    it("maps shares to member IDs accurately", () => {
        const result = splitFareByMemberIds(100, ["u1", "u2", "u3"]);
        expect(result.shares).toEqual([
            { userId: "u1", amount: 34 },
            { userId: "u2", amount: 33 },
            { userId: "u3", amount: 33 }
        ]);
    });
});

describe("Matching & Ranking (pure)", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    const t = (minOffset) => new Date(now.getTime() + minOffset * 60000);

    it("ranks by time overlap (60%), same pickup (25%), confirmed members (15%) and excludes edge cases", () => {
        const trips = [
            {
                _id: "trip-touching",
                ownerId: "o0",
                ownerGender: "PREFER_NOT_TO_SAY",
                pickup: { name: "Campus" },
                destination: { name: "IGI Airport" },
                startsAt: t(120),
                endsAt: t(180),
                totalSeats: 4,
                availableSeats: 2,
                availableLuggage: 2,
                memberIds: ["o0", "m1"],
                status: "OPEN"
            },
            {
                _id: "trip-best",
                ownerId: "o1",
                ownerGender: "MALE",
                pickup: { name: "Campus" },
                destination: { name: "IGI Airport" },
                startsAt: t(60),
                endsAt: t(120),
                totalSeats: 4,
                availableSeats: 2,
                availableLuggage: 2,
                memberIds: ["o1", "m2"],
                status: "OPEN"
            },
            {
                _id: "trip-partial",
                ownerId: "o2",
                ownerGender: "PREFER_NOT_TO_SAY",
                pickup: { name: "Rohini" },
                destination: { name: "IGI Airport" },
                startsAt: t(90),
                endsAt: t(150),
                totalSeats: 4,
                availableSeats: 3,
                availableLuggage: 2,
                memberIds: ["o2"],
                status: "OPEN"
            },
            {
                _id: "trip-blocked",
                ownerId: "blocked-user",
                pickup: { name: "Campus" },
                destination: { name: "IGI Airport" },
                startsAt: t(60),
                endsAt: t(120),
                totalSeats: 4,
                availableSeats: 3,
                availableLuggage: 2,
                memberIds: ["blocked-user"],
                status: "OPEN"
            },
            {
                _id: "trip-female-only",
                ownerId: "o3",
                ownerGender: "FEMALE",
                sameGenderOnly: true,
                pickup: { name: "Campus" },
                destination: { name: "IGI Airport" },
                startsAt: t(60),
                endsAt: t(120),
                totalSeats: 4,
                availableSeats: 3,
                availableLuggage: 2,
                memberIds: ["o3"],
                status: "OPEN"
            }
        ];

        const results = matchTrips(trips, {
            now,
            destination: "Airport",
            pickup: "Campus",
            startsAt: t(60),
            endsAt: t(120),
            seatsNeeded: 1,
            bagsNeeded: 1,
            searcherGender: "MALE",
            blockedUserIds: ["blocked-user"]
        });

        expect(results.map(r => r.trip._id)).toEqual(["trip-best", "trip-partial"]);
        expect(results[0].reason).toContain("60 min overlap");
        expect(results[0].reason).toContain("same pickup");
        expect(results[0].reason).toContain("2 members confirmed");
    });

    it("matches nearby & in-between riders within 30km, excludes far riders, and splits dynamic segment fares", () => {
        const iitToIgiTrip = {
            _id: "iit-igi",
            ownerId: "o1",
            pickup: { name: "IIT Delhi", location: { type: "Point", coordinates: [77.1925, 28.5450] } },
            destination: { name: "IGI Airport T3", location: { type: "Point", coordinates: [77.0880, 28.5562] } },
            startsAt: t(60),
            endsAt: t(120),
            totalSeats: 4,
            availableSeats: 3,
            availableLuggage: 2,
            memberIds: ["o1"],
            estimatedFare: 900,
            status: "OPEN"
        };

        // Hauz Khas (~1.5km from IIT Delhi) -> matches within 30km
        const hauzKhasMatch = matchTrips([iitToIgiTrip], {
            now,
            destination: "IGI Airport",
            pickupCoords: [77.2066, 28.5494],
            destCoords: [77.0880, 28.5562],
            maxRadiusKm: 30,
            startsAt: t(60),
            endsAt: t(120)
        });
        expect(hauzKhasMatch).toHaveLength(1);
        expect(hauzKhasMatch[0].pickupDistanceKm).toBeLessThan(5);

        // Vasant Vihar (in-between IIT Delhi and IGI Airport) -> matches as in-between
        const inBetweenMatch = matchTrips([iitToIgiTrip], {
            now,
            destination: "IGI Airport",
            pickupCoords: [77.1550, 28.5550],
            destCoords: [77.0880, 28.5562],
            maxRadiusKm: 30,
            startsAt: t(60),
            endsAt: t(120)
        });
        expect(inBetweenMatch).toHaveLength(1);
        expect(inBetweenMatch[0].isInBetween).toBe(true);

        // Meerut (~65km away) -> excluded (> 30km)
        const farMatch = matchTrips([iitToIgiTrip], {
            now,
            destination: "IGI Airport",
            pickupCoords: [77.7064, 28.9845],
            destCoords: [77.0880, 28.5562],
            maxRadiusKm: 30,
            startsAt: t(60),
            endsAt: t(120)
        });
        expect(farMatch).toHaveLength(0);

        // Dynamic segment pricing sums to exact totalFare
        const weighted = splitFareWeighted(900, [1, 0.5]);
        expect(weighted).toEqual([600, 300]);
        expect(weighted.reduce((a, b) => a + b, 0)).toBe(900);
    });

    it("highlights and ranks verified student rides first when searcher is a verified student", () => {
        const publicRide = {
            _id: "public-ride",
            ownerId: "u1",
            ownerIsVerifiedStudent: false,
            pickup: { name: "IIT Delhi", location: { type: "Point", coordinates: [77.1925, 28.5450] } },
            destination: { name: "IGI Airport", location: { type: "Point", coordinates: [77.0880, 28.5562] } },
            startsAt: t(60),
            endsAt: t(120),
            totalSeats: 4,
            availableSeats: 3,
            availableLuggage: 2,
            memberIds: ["u1"],
            status: "OPEN"
        };
        const studentRide = {
            ...publicRide,
            _id: "student-ride",
            ownerId: "u2",
            ownerIsVerifiedStudent: true,
            studentsOnly: true
        };

        const ranked = matchTrips([publicRide, studentRide], {
            now,
            destination: "IGI Airport",
            pickupCoords: [77.1925, 28.5450],
            destCoords: [77.0880, 28.5562],
            startsAt: t(60),
            endsAt: t(120),
            searcherIsStudent: true
        });

        expect(ranked.map(r => r.trip._id)).toEqual(["student-ride", "public-ride"]);
        expect(ranked[0].isStudentHighlight).toBe(true);
        expect(ranked[1].isStudentHighlight).toBe(false);
    });
});
