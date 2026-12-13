import { z } from "zod";

const pointSchema = z.object({
    name: z.string().trim().min(2).max(150),
    address: z.string().trim().max(250).optional(),
    coordinates: z.tuple([
        z.number().min(-180).max(180),
        z.number().min(-90).max(90)
    ])
});

export const createTripSchema = z.object({
    pickup: pointSchema,
    destination: pointSchema,
    stopovers: z.array(pointSchema).max(5).optional().default([]),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    totalSeats: z.number().int().min(2).max(12),
    luggageCapacity: z.number().int().min(0).max(20).default(0),
    estimatedFare: z.number().int().min(0).max(50000),
    bookingMode: z.enum(["INSTANT", "APPROVAL"]).optional().default("APPROVAL"),
    sameGenderOnly: z.boolean().default(false),
    studentsOnly: z.boolean().default(false),
    maxPickupDistance: z.number().min(1).max(30).default(15),
    notes: z.string().trim().max(500).default("")
}).refine(
    data => data.startsAt > new Date(),
    { message: "Trip start time must be in the future", path: ["startsAt"] }
).refine(
    data => data.endsAt > data.startsAt,
    { message: "End time must be after start time", path: ["endsAt"] }
);

export const multiDateTripSchema = createTripSchema.safeExtend({
    dates: z.array(z.coerce.date()).min(1).max(10)
});

export const editTripSchema = z.object({
    estimatedFare: z.number().int().min(0).max(50000).optional(),
    notes: z.string().trim().max(500).optional(),
    sameGenderOnly: z.boolean().optional(),
    studentsOnly: z.boolean().optional()
});

export const searchTripsSchema = z.object({
    destination: z.string().trim().min(1).max(150),
    pickup: z.string().trim().max(150).optional().default(""),
    pickupLng: z.coerce.number().min(-180).max(180).optional(),
    pickupLat: z.coerce.number().min(-90).max(90).optional(),
    destLng: z.coerce.number().min(-180).max(180).optional(),
    destLat: z.coerce.number().min(-90).max(90).optional(),
    maxRadiusKm: z.coerce.number().min(1).max(50).optional().default(30),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    seatsNeeded: z.coerce.number().int().min(1).max(6).default(1),
    bagsNeeded: z.coerce.number().int().min(0).max(10).default(0),
    studentsOnly: z.preprocess(
        (val) => val === true || val === "true",
        z.boolean()
    ).optional().default(false),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20)
}).refine(
    data => data.endsAt > data.startsAt,
    { message: "Search end time must be after start time", path: ["endsAt"] }
);

export const joinTripSchema = z.object({
    bags: z.number().int().min(0).max(10).default(0),
    customPickup: z.string().trim().max(150).optional().default(""),
    customDrop: z.string().trim().max(150).optional().default(""),
    customPickupCoords: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional(),
    customDropCoords: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional(),
    message: z.string().trim().max(500).optional().default("")
});
