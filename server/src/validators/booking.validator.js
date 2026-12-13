import { z } from "zod";

const geoPointInput = z.object({
    name: z.string().trim().min(2).max(150),
    address: z.string().trim().max(250).optional(),
    coordinates: z.tuple([
        z.number().min(-180).max(180),
        z.number().min(-90).max(90)
    ])
});

export const createBookingSchema = z.object({
    cabId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid cab ID"),
    pickup: geoPointInput,
    drop: geoPointInput,
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    isShareable: z.boolean().default(false),
    studentsOnly: z.boolean().default(false),
    seatsRequested: z.number().int().min(1).max(6).default(1),
    luggageRequested: z.number().int().min(0).max(10).default(0)
}).refine(
    data => data.startsAt > new Date(),
    { message: "Booking start time must be in the future", path: ["startsAt"] }
).refine(
    data => data.endsAt > data.startsAt,
    { message: "End time must be after start time", path: ["endsAt"] }
);

export const updateBookingStatusSchema = z.object({
    status: z.enum(["ACCEPTED", "REJECTED", "ARRIVING", "ONGOING", "COMPLETED", "CANCELLED"]),
    cancellationReason: z.string().trim().max(300).optional()
});

export const shareBookingSchema = z.object({
    studentsOnly: z.boolean().optional().default(false),
    sameGenderOnly: z.boolean().optional().default(false),
    notes: z.string().trim().max(500).optional().default("")
});
