import { describe, it, expect } from "vitest";

import {
  driverApplicationSchema,
  vehicleApplicationSchema,
  reviewDecisionSchema
} from "../src/validators/driver.validator.js";

describe("Driver application validation", () => {
  it("accepts a valid future-expiry application", () => {
    const result = driverApplicationSchema.safeParse({
      licenseNumber: "DL-12345-2026",
      licenseDocumentKey: "private/license-document-123",
      licenseExpiryDate: "2030-12-31"
    });

    expect(result.success).toBe(true);
  });

  it("rejects an expired licence", () => {
    const result = driverApplicationSchema.safeParse({
      licenseNumber: "DL-12345",
      licenseDocumentKey: "private/license-document-123",
      licenseExpiryDate: "2020-01-01"
    });

    expect(result.success).toBe(false);
  });
});

describe("Vehicle application validation", () => {
  it("accepts a valid vehicle", () => {
    const result = vehicleApplicationSchema.safeParse({
      vehicleNumber: "DL 01 AB 1234",
      vehicleModel: "Maruti Swift",
      vehicleType: "HATCHBACK",
      totalSeats: 5,
      rcDocumentKey: "private/rc-document-123"
    });

    expect(result.success).toBe(true);
  });

  it("rejects a vehicle with more than 12 seats", () => {
    const result = vehicleApplicationSchema.safeParse({
      vehicleNumber: "DL 01 AB 1234",
      vehicleModel: "Large Vehicle",
      vehicleType: "OTHER",
      totalSeats: 13,
      rcDocumentKey: "private/rc-document-123"
    });

    expect(result.success).toBe(false);
  });
});

describe("Admin review validation", () => {
  it("accepts approval without a rejection reason", () => {
    expect(
      reviewDecisionSchema.safeParse({ decision: "APPROVED" }).success
    ).toBe(true);
  });

  it("requires a reason for rejection", () => {
    expect(
      reviewDecisionSchema.safeParse({ decision: "REJECTED" }).success
    ).toBe(false);
  });

  it("accepts resubmission when a reason is supplied", () => {
    expect(
      reviewDecisionSchema.safeParse({
        decision: "RESUBMISSION_REQUIRED",
        rejectionReason: "Please upload a clearer document"
      }).success
    ).toBe(true);
  });
});
