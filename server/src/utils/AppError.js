import { StatusCodes } from "http-status-codes";

export default class AppError extends Error {
    constructor(message, statusCode = StatusCodes.INTERNAL_SERVER_ERROR) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        Error.captureStackTrace?.(this, this.constructor);
    }
}
