import { describe, it, expect } from "vitest";
import { StatusCodes } from "http-status-codes";
import AppError from "../src/utils/AppError.js";

describe("AppError", () => {
    it("stores the supplied HTTP status code", () => {
        const error = new AppError(
            "Application already pending",
            StatusCodes.CONFLICT
        );

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe("AppError");
        expect(error.message).toBe("Application already pending");
        expect(error.statusCode).toBe(StatusCodes.CONFLICT);
    });

    it("defaults to internal server error", () => {
        const error = new AppError("Unexpected error");

        expect(error.statusCode).toBe(
            StatusCodes.INTERNAL_SERVER_ERROR
        );
    });
});
