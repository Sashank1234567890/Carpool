import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import { StatusCodes } from "http-status-codes";

import authRoutes from "./routes/auth.routes.js";
import { csrfProtect } from "./middleware/csrf.middleware.js";
import { requestLoggerAndId, resolveTenantContext } from "./middleware/tenant.middleware.js";

const app = express();

app.use(helmet());

app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
}));

app.use(express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
        req.rawBody = buf.toString("utf8");
    }
}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(csrfProtect);
app.use(requestLoggerAndId);
app.use(resolveTenantContext);

const tenantApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 5000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Workspace rate limit exceeded. Please slow down." }
});
app.use("/api", tenantApiLimiter);

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "CabPool API is running"
    });
});

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is healthy"
    });
});

app.get("/api/ready", (req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
        success: dbReady,
        dbState: mongoose.connection.readyState,
        tenant: req.tenant?.slug || "public"
    });
});

app.use("/api/auth", authRoutes);

import driverRoutes from "./routes/driver.routes.js";
import adminDriverRoutes from "./routes/admin-driver.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import tripRoutes from "./routes/trip.routes.js";
import requestRoutes from "./routes/request.routes.js";
import studentVerificationRoutes from "./routes/student-verification.routes.js";
import adminStudentRoutes from "./routes/admin-student.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import safetyRoutes from "./routes/safety.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import ratingRoutes from "./routes/rating.routes.js";
import mediaRoutes from "./routes/media.routes.js";
import tenantRoutes from "./routes/tenant.routes.js";
import billingRoutes from "./routes/billing.routes.js";
import tenantAdminRoutes from "./routes/tenant-admin.routes.js";
import superAdminRoutes from "./routes/super-admin.routes.js";

app.use("/api/drivers", driverRoutes);
app.use("/api/admin/driver-verification", adminDriverRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/student-verification", studentVerificationRoutes);
app.use("/api/admin/student-verification", adminStudentRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/safety", safetyRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ratings", ratingRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/tenants", tenantRoutes);
app.use("/api/billing", billingRoutes);
app.use("/api/tenant-admin", tenantAdminRoutes);
app.use("/api/super-admin", superAdminRoutes);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  let status = StatusCodes.INTERNAL_SERVER_ERROR;
  let message = "Internal server error";

  if (error.name === "ZodError") {
    status = StatusCodes.BAD_REQUEST;
    message = "Validation failed";
  } else if (error.code === 11000) {
    status = StatusCodes.CONFLICT;
    message = "A record with this value already exists";
  } else if (error.name === "CastError") {
    status = StatusCodes.BAD_REQUEST;
    message = "Invalid resource identifier";
  } else if (error.name === "ValidationError") {
    status = StatusCodes.BAD_REQUEST;
    message = "Database validation failed";
  } else if (
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 600
  ) {
    status = error.statusCode;
    message = error.message;
  }

  if (status === StatusCodes.INTERNAL_SERVER_ERROR) {
    console.error("API error:", error.message);
  }

  res.status(status).json({
    success: false,
    message,
    ...(typeof error.code === "string" ? { code: error.code } : {}),
    ...(error.name === "ZodError" ? { errors: error.issues } : {})
  });
});

export default app;
