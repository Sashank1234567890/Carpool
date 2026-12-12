#!/bin/bash
set -Eeuo pipefail

ROOT="/Users/sashank/Desktop/devweb/Carpool"
SERVER="$ROOT/server"

cd "$SERVER"

echo "========================================"
echo "       CABPOOL AUTHENTICATION"
echo "========================================"

# 1. Verify existing project
for file in package.json src/models/User.js src/models/Otp.js src/config/db.js src/server.js; do
    if [ ! -f "$file" ]; then
        echo "ERROR: Missing $file"
        exit 1
    fi
done

echo "[1/9] Existing models verified."

# 2. Install required packages
npm install bcryptjs jsonwebtoken nodemailer zod express-rate-limit supertest vitest

mkdir -p src/services src/validators src/middleware src/controllers src/routes tests

# 3. Environment configuration
touch .env .gitignore

if ! grep -q '^JWT_SECRET=' .env; then
    echo "JWT_SECRET=$(openssl rand -hex 32)" >> .env
fi

grep -q '^JWT_EXPIRES_IN=' .env || echo 'JWT_EXPIRES_IN=7d' >> .env
grep -q '^COOKIE_NAME=' .env || echo 'COOKIE_NAME=cabpool_token' >> .env
grep -q '^OTP_EXPIRES_MINUTES=' .env || echo 'OTP_EXPIRES_MINUTES=10' >> .env
grep -q '^CLIENT_URL=' .env || echo 'CLIENT_URL=http://localhost:5173' >> .env
grep -q '^NODE_ENV=' .env || echo 'NODE_ENV=development' >> .env

grep -Fxq '.env' .gitignore || echo '.env' >> .gitignore
grep -Fxq 'node_modules/' .gitignore || echo 'node_modules/' >> .gitignore

echo "[2/9] Environment configured."

# 4. Email service
cat > src/services/email.service.js <<'EOF'
import nodemailer from "nodemailer";

const sendEmail = async ({ to, subject, text, html }) => {
    const {
        SMTP_HOST,
        SMTP_PORT,
        SMTP_USER,
        SMTP_PASS
    } = process.env;

    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
        throw new Error("SMTP_NOT_CONFIGURED");
    }

    const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT || 587),
        secure: Number(SMTP_PORT || 587) === 465,
        auth: {
            user: SMTP_USER,
            pass: SMTP_PASS
        }
    });

    await transporter.sendMail({
        from: process.env.EMAIL_FROM || SMTP_USER,
        to,
        subject,
        text,
        html
    });
};

export default sendEmail;
EOF

# 5. Validation
cat > src/validators/auth.validator.js <<'EOF'
import { z } from "zod";

export const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    password: z.string().min(8).max(72),
    age: z.coerce.number().int().min(18).max(100).optional(),
    gender: z.enum([
        "MALE",
        "FEMALE",
        "OTHER",
        "PREFER_NOT_TO_SAY"
    ]).optional()
});

export const verifyEmailSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    otp: z.string().regex(/^[0-9]{6}$/)
});

export const loginSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase()),
    password: z.string().min(1).max(72)
});

export const resendOtpSchema = z.object({
    email: z.string().trim().email().transform(value => value.toLowerCase())
});
EOF

# 6. Authentication middleware
cat > src/middleware/auth.middleware.js <<'EOF'
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const protect = async (req, res, next) => {
    try {
        const cookieName = process.env.COOKIE_NAME || "cabpool_token";
        const token = req.cookies?.[cookieName];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.sub);

        if (!user || user.isDeleted || user.suspendedAt) {
            return res.status(401).json({
                success: false,
                message: "Account unavailable."
            });
        }

        req.user = user;
        next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication."
        });
    }
};

export default protect;
EOF

# 7. Authentication controller
cat > src/controllers/auth.controller.js <<'EOF'
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomInt } from "crypto";

import User from "../models/User.js";
import Otp from "../models/Otp.js";
import sendEmail from "../services/email.service.js";

const OTP_PURPOSE = "EMAIL_VERIFICATION";

const createOtp = () => String(randomInt(100000, 1000000));

const createAndSendOtp = async email => {
    const otp = createOtp();
    const otpHash = await bcrypt.hash(otp, 10);

    const expiresAt = new Date(
        Date.now() +
        Number(process.env.OTP_EXPIRES_MINUTES || 10) * 60 * 1000
    );

    await Otp.findOneAndUpdate(
        {
            target: email,
            purpose: OTP_PURPOSE
        },
        {
            $set: {
                otpHash,
                expiresAt,
                attempts: 0
            }
        },
        {
            upsert: true,
            new: true,
            runValidators: true
        }
    );

    await sendEmail({
        to: email,
        subject: "Verify your CabPool account",
        text: `Your CabPool OTP is ${otp}. It expires in 10 minutes.`,
        html: `
            <h2>Welcome to CabPool</h2>
            <p>Your verification code:</p>
            <h1>${otp}</h1>
            <p>This code expires in 10 minutes.</p>
        `
    });
};

const createToken = user => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is missing.");
    }

    return jwt.sign(
        { sub: user._id.toString() },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
};

const setAuthCookie = (res, token) => {
    res.cookie(
        process.env.COOKIE_NAME || "cabpool_token",
        token,
        {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: "/"
        }
    );
};

const publicUser = user => ({
    id: user._id,
    name: user.name,
    email: user.email,
    age: user.age,
    gender: user.gender,
    roles: user.roles,
    isEmailVerified: user.isEmailVerified,
    privacy: user.privacy
});

export const register = async (req, res) => {
    let user;

    try {
        const { name, email, password, age, gender } = req.body;

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        user = await User.create({
            name,
            email,
            passwordHash,
            age,
            gender,
            roles: ["RIDER"]
        });

        await createAndSendOtp(email);

        return res.status(201).json({
            success: true,
            message: "Account created. Check your email for the verification code."
        });
    } catch (error) {
        if (user) {
            await User.deleteOne({ _id: user._id }).catch(() => {});
            await Otp.deleteOne({
                target: user.email,
                purpose: OTP_PURPOSE
            }).catch(() => {});
        }

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        if (error.message === "SMTP_NOT_CONFIGURED") {
            return res.status(503).json({
                success: false,
                message: "Email service is not configured."
            });
        }

        console.error("Registration failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Registration could not be completed."
        });
    }
};

export const verifyEmail = async (req, res) => {
    try {
        const { email, otp } = req.body;

        // Atomically count attempts and prevent more than five guesses.
        const record = await Otp.findOneAndUpdate(
            {
                target: email,
                purpose: OTP_PURPOSE,
                expiresAt: { $gt: new Date() },
                attempts: { $lt: 5 }
            },
            {
                $inc: { attempts: 1 }
            },
            { new: true }
        ).select("+otpHash");

        if (!record) {
            return res.status(400).json({
                success: false,
                message: "Invalid, expired or unavailable verification code."
            });
        }

        const valid = await bcrypt.compare(otp, record.otpHash);

        if (!valid) {
            return res.status(400).json({
                success: false,
                message: "Invalid, expired or unavailable verification code."
            });
        }

        const user = await User.findOneAndUpdate(
            {
                email,
                isEmailVerified: false,
                isDeleted: false
            },
            {
                $set: { isEmailVerified: true }
            },
            { new: true }
        );

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Account could not be verified."
            });
        }

        await Otp.deleteOne({ _id: record._id });

        return res.status(200).json({
            success: true,
            message: "Email verified successfully. You can now log in."
        });
    } catch (error) {
        console.error("Email verification failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Email verification failed."
        });
    }
};

export const resendOtp = async (req, res) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({
            email,
            isEmailVerified: false,
            isDeleted: false
        });

        if (!user) {
            return res.status(200).json({
                success: true,
                message: "If an unverified account exists, a new code will be sent."
            });
        }

        await createAndSendOtp(email);

        return res.status(200).json({
            success: true,
            message: "A new verification code has been sent."
        });
    } catch (error) {
        console.error("OTP resend failed:", error.message);

        return res.status(503).json({
            success: false,
            message: "Unable to send a verification code."
        });
    }
};

export const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({
            email,
            isDeleted: false
        }).select("+passwordHash");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        if (user.suspendedAt) {
            return res.status(403).json({
                success: false,
                message: "This account is suspended."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        if (!user.isEmailVerified) {
            return res.status(403).json({
                success: false,
                message: "Please verify your email before logging in."
            });
        }

        setAuthCookie(res, createToken(user));

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Login failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
};

export const logout = async (req, res) => {
    res.clearCookie(
        process.env.COOKIE_NAME || "cabpool_token",
        {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/"
        }
    );

    return res.status(200).json({
        success: true,
        message: "Logged out successfully."
    });
};

export const getMe = async (req, res) => {
    return res.status(200).json({
        success: true,
        user: publicUser(req.user)
    });
};
EOF

# 8. Routes
cat > src/routes/auth.routes.js <<'EOF'
import express from "express";
import rateLimit from "express-rate-limit";

import {
    register,
    verifyEmail,
    resendOtp,
    login,
    logout,
    getMe
} from "../controllers/auth.controller.js";

import protect from "../middleware/auth.middleware.js";

import {
    registerSchema,
    verifyEmailSchema,
    loginSchema,
    resendOtpSchema
} from "../validators/auth.validator.js";

const router = express.Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many attempts. Please try again later."
    }
});

const validate = schema => (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid request data.",
            errors: result.error.issues.map(issue => ({
                field: issue.path.join("."),
                message: issue.message
            }))
        });
    }

    req.body = result.data;
    next();
};

router.post("/register", authLimiter, validate(registerSchema), register);
router.post("/verify-email", authLimiter, validate(verifyEmailSchema), verifyEmail);
router.post("/resend-otp", authLimiter, validate(resendOtpSchema), resendOtp);
router.post("/login", authLimiter, validate(loginSchema), login);
router.post("/logout", logout);
router.get("/me", protect, getMe);

export default router;
EOF

# 9. Preserve old app.js and mount routes
cp src/app.js "src/app.js.backup.$(date +%Y%m%d%H%M%S)"

cat > src/app.js <<'EOF'
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes.js";

const app = express();

app.use(helmet());

app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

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

app.use("/api/auth", authRoutes);

export default app;
EOF

# Tests
cat > tests/auth.validator.test.js <<'EOF'
import { describe, it, expect } from "vitest";

import {
    registerSchema,
    verifyEmailSchema,
    loginSchema,
    resendOtpSchema
} from "../src/validators/auth.validator.js";

describe("Authentication validation", () => {
    it("accepts valid registration data and normalizes email", () => {
        const result = registerSchema.safeParse({
            name: "Test User",
            email: "TEST@example.com",
            password: "password123",
            age: 21,
            gender: "MALE"
        });

        expect(result.success).toBe(true);
        expect(result.data.email).toBe("test@example.com");
    });

    it("rejects weak passwords", () => {
        expect(registerSchema.safeParse({
            name: "Test User",
            email: "test@example.com",
            password: "123"
        }).success).toBe(false);
    });

    it("rejects invalid email", () => {
        expect(registerSchema.safeParse({
            name: "Test User",
            email: "invalid",
            password: "password123"
        }).success).toBe(false);
    });

    it("rejects age below 18", () => {
        expect(registerSchema.safeParse({
            name: "Test User",
            email: "test@example.com",
            password: "password123",
            age: 17
        }).success).toBe(false);
    });

    it("accepts a six-digit OTP", () => {
        expect(verifyEmailSchema.safeParse({
            email: "test@example.com",
            otp: "123456"
        }).success).toBe(true);
    });

    it("rejects an invalid OTP", () => {
        expect(verifyEmailSchema.safeParse({
            email: "test@example.com",
            otp: "123"
        }).success).toBe(false);
    });

    it("accepts valid login data", () => {
        expect(loginSchema.safeParse({
            email: "test@example.com",
            password: "password123"
        }).success).toBe(true);
    });

    it("accepts valid resend OTP data", () => {
        expect(resendOtpSchema.safeParse({
            email: "test@example.com"
        }).success).toBe(true);
    });
});
EOF

cat > tests/health.test.js <<'EOF'
import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("CabPool API", () => {
    it("returns a healthy response", async () => {
        const response = await request(app).get("/api/health");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Server is healthy");
    });

    it("returns the API root response", async () => {
        const response = await request(app).get("/");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
    });

    it("protects the current-user endpoint", async () => {
        const response = await request(app).get("/api/auth/me");

        expect(response.status).toBe(401);
    });
});
EOF

echo ""
echo "[3/9] Authentication files created."

# Syntax checks
echo ""
echo "[4/9] Checking JavaScript syntax..."

FILES=(
    src/app.js
    src/services/email.service.js
    src/validators/auth.validator.js
    src/middleware/auth.middleware.js
    src/controllers/auth.controller.js
    src/routes/auth.routes.js
    tests/auth.validator.test.js
    tests/health.test.js
)

for file in "${FILES[@]}"; do
    node --check "$file"
    echo "PASS: $file"
done

# Test suite
echo ""
echo "[5/9] Running automated tests..."
npm test -- --run

# Verify imports
echo ""
echo "[6/9] Checking application imports..."
node --input-type=module -e "import('./src/app.js').then(() => console.log('PASS: Application imports successfully'))"

# MongoDB connection check
echo ""
echo "[7/9] Checking MongoDB connection..."

if node --input-type=module <<'EOF'
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

try {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is missing.");
    }

    await mongoose.connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 10000
    });

    console.log("PASS: MongoDB connected.");
    await mongoose.disconnect();
} catch (error) {
    console.error("MongoDB check failed:", error.message);
    process.exitCode = 1;
}
EOF
then
    echo "MongoDB check completed."
else
    echo "WARNING: MongoDB connection check failed. Check your local .env and Atlas access."
fi

# SMTP status
echo ""
echo "[8/9] Checking SMTP configuration..."

if grep -q '^SMTP_USER=.' .env && grep -q '^SMTP_PASS=.' .env; then
    echo "SMTP credentials appear configured."
else
    echo "PENDING: SMTP credentials not configured; real OTP email delivery cannot be tested."
fi

# Final summary
echo ""
echo "[9/9] Final verification"
echo "========================================"
echo "Authentication endpoints:"
echo "POST /api/auth/register"
echo "POST /api/auth/verify-email"
echo "POST /api/auth/resend-otp"
echo "POST /api/auth/login"
echo "POST /api/auth/logout"
echo "GET  /api/auth/me"
echo "========================================"
echo "Authentication setup script finished."
echo "Review all test and database results above."
