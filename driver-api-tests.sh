#!/bin/bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
SERVER="$ROOT/server"
cd "$SERVER"

echo "===== 1. Fixing express-rate-limit import ====="

python3 <<'PY'
from pathlib import Path

p = Path("src/routes/auth.routes.js")
s = p.read_text()

s = s.replace(
    'import rateLimit from "express-rate-limit";',
    'import { rateLimit } from "express-rate-limit";'
)

if 'import { StatusCodes } from "http-status-codes";' not in s:
    s = s.replace(
        'import { rateLimit } from "express-rate-limit";',
        'import { rateLimit } from "express-rate-limit";\nimport { StatusCodes } from "http-status-codes";'
    )

s = s.replace(
    'return res.status(400).json({',
    'return res.status(StatusCodes.BAD_REQUEST).json({'
)

p.write_text(s)
PY

echo "===== 2. Creating protected route tests ====="

cat > tests/driver.routes.test.js <<'EOF'
import { describe, it, expect } from "vitest";
import request from "supertest";
import { StatusCodes } from "http-status-codes";
import app from "../src/app.js";

describe("Driver API authentication", () => {
    it("rejects unauthenticated driver application requests", async () => {
        const response = await request(app)
            .post("/api/drivers/apply")
            .send({});

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
        expect(response.body.success).toBe(false);
    });

    it("rejects unauthenticated vehicle application requests", async () => {
        const response = await request(app)
            .post("/api/drivers/vehicles")
            .send({});

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });

    it("rejects unauthenticated verification requests", async () => {
        const response = await request(app)
            .get("/api/drivers/me");

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });
});

describe("Admin API authentication", () => {
    it("rejects unauthenticated pending application requests", async () => {
        const response = await request(app)
            .get("/api/admin/driver-verification/pending");

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });

    it("rejects unauthenticated driver review requests", async () => {
        const response = await request(app)
            .patch("/api/admin/driver-verification/drivers/000000000000000000000000/review")
            .send({ decision: "APPROVED" });

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });

    it("rejects unauthenticated vehicle review requests", async () => {
        const response = await request(app)
            .patch("/api/admin/driver-verification/vehicles/000000000000000000000000/review")
            .send({ decision: "APPROVED" });

        expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
    });
});
EOF

echo "===== 3. Syntax checks ====="

node --check src/routes/auth.routes.js
node --check tests/driver.routes.test.js

echo "===== 4. App import ====="

node --input-type=module -e \
"import('./src/app.js').then(() => console.log('APP IMPORT PASS')).catch(e => { console.error(e); process.exit(1); })"

echo "===== 5. Running all tests ====="

npm test -- --run

echo "======================================"
echo " DRIVER API TEST SETUP COMPLETE"
echo "======================================"
