import { z } from "zod";

const documentKey = z.string().trim().min(5).max(300);

export const driverApplicationSchema = z.object({
  licenseNumber: z.string().trim().min(5).max(30)
    .regex(/^[A-Za-z0-9 -]+$/),
  licenseDocumentKey: documentKey,
  licenseExpiryDate: z.coerce.date().refine(
    date => date > new Date(),
    "Driving licence must not be expired"
  )
});

export const vehicleApplicationSchema = z.object({
  vehicleNumber: z.string().trim().min(5).max(20)
    .regex(/^[A-Za-z0-9 -]+$/),
  vehicleModel: z.string().trim().min(2).max(80),
  vehicleType: z.enum(["HATCHBACK", "SEDAN", "SUV", "OTHER"]),
  totalSeats: z.number().int().min(2).max(12),
  luggageCapacity: z.number().min(0).max(20).default(0),
  rcDocumentKey: documentKey,
  insuranceDocumentKey: documentKey.nullable().optional(),
  pucDocumentKey: documentKey.nullable().optional()
});

export const reviewDecisionSchema = z.object({
  decision: z.enum([
    "APPROVED",
    "REJECTED",
    "RESUBMISSION_REQUIRED"
  ]),
  rejectionReason: z.string().trim().max(500).optional()
}).refine(
  data => data.decision === "APPROVED" ||
    Boolean(data.rejectionReason),
  {
    message: "A reason is required for rejection or resubmission",
    path: ["rejectionReason"]
  }
);
