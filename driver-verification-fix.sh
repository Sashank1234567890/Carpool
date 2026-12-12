#!/bin/bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
SERVER="$ROOT/server"
cd "$SERVER"

echo "======================================"
echo " CABPOOL DRIVER ERROR HANDLING FIX"
echo "======================================"

echo "[1/5] Creating reusable AppError..."

mkdir -p src/utils

cat > src/utils/AppError.js <<'EOF'
import { StatusCodes } from "http-status-codes";

export default class AppError extends Error {
    constructor(message, statusCode = StatusCodes.INTERNAL_SERVER_ERROR) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        Error.captureStackTrace?.(this, this.constructor);
    }
}
EOF

echo "[2/5] Updating driver service..."

python3 <<'PY'
from pathlib import Path

p = Path("src/services/driver.service.js")
s = p.read_text()

if 'import AppError from "../utils/AppError.js";' not in s:
    s = 'import AppError from "../utils/AppError.js";\nimport { StatusCodes } from "http-status-codes";\n' + s

replacements = {
    'throw new Error("Verified account required");':
    'throw new AppError("Verified account required", StatusCodes.FORBIDDEN);',

    'throw new Error("Suspended drivers cannot reapply");':
    'throw new AppError("Suspended drivers cannot reapply", StatusCodes.FORBIDDEN);',

    'throw new Error("Driver is already approved");':
    'throw new AppError("Driver is already approved", StatusCodes.CONFLICT);',

    'throw new Error("Application is already pending");':
    'throw new AppError("Application is already pending", StatusCodes.CONFLICT);',

    'throw new Error("Approved driving licence required first");':
    'throw new AppError("Approved driving licence required first", StatusCodes.FORBIDDEN);'
}

for old, new in replacements.items():
    if old not in s:
        raise SystemExit(f"Expected code not found in driver.service.js: {old}")
    s = s.replace(old, new)

p.write_text(s)
PY

echo "[3/5] Updating admin review service..."

python3 <<'PY'
from pathlib import Path

p = Path("src/services/driver-review.service.js")
s = p.read_text()

if 'import AppError from "../utils/AppError.js";' not in s:
    s = 'import AppError from "../utils/AppError.js";\nimport { StatusCodes } from "http-status-codes";\n' + s

old_driver = '''    throw new Error(
      exists ? "Application is not reviewable" : "Driver application not found"
    );'''

new_driver = '''    throw new AppError(
      exists ? "Application is not reviewable" : "Driver application not found",
      exists ? StatusCodes.CONFLICT : StatusCodes.NOT_FOUND
    );'''

old_vehicle = '''    throw new Error(
      exists ? "Vehicle application is not reviewable" : "Vehicle application not found"
    );'''

new_vehicle = '''    throw new AppError(
      exists ? "Vehicle application is not reviewable" : "Vehicle application not found",
      exists ? StatusCodes.CONFLICT : StatusCodes.NOT_FOUND
    );'''

if old_driver not in s:
    raise SystemExit("Driver review error block not found.")
if old_vehicle not in s:
    raise SystemExit("Vehicle review error block not found.")

s = s.replace(old_driver, new_driver)
s = s.replace(old_vehicle, new_vehicle)

p.write_text(s)
PY

echo "[4/5] Updating global error handler..."

python3 <<'PY'
from pathlib import Path

p = Path("src/app.js")
s = p.read_text()

if 'import { StatusCodes } from "http-status-codes";' not in s:
    s = s.replace(
        'import cookieParser from "cookie-parser";',
        'import cookieParser from "cookie-parser";\nimport { StatusCodes } from "http-status-codes";'
    )

start = s.find('app.use((error, req, res, next) => {')
end = s.find('\n\nexport default app;', start)

if start == -1 or end == -1:
    raise SystemExit("Could not safely locate the global error handler.")

handler = '''app.use((error, req, res, next) => {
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
    ...(error.name === "ZodError" ? { errors: error.issues } : {})
  });
});'''

s = s[:start] + handler + s[end:]
p.write_text(s)
PY

echo "[5/5] Adding AppError tests..."

cat > tests/app-error.test.js <<'EOF'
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
EOF

echo ""
echo "===== JAVASCRIPT SYNTAX CHECK ====="

find src tests -type f -name "*.js" -print0 |
while IFS= read -r -d '' file; do
    node --check "$file"
    echo "PASS: $file"
done

echo ""
echo "===== APP IMPORT CHECK ====="

node --input-type=module -e \
"import('./src/app.js').then(() => console.log('APP IMPORT PASS')).catch(e => { console.error(e); process.exit(1); })"

echo ""
echo "===== AUTOMATED TESTS ====="
npm test -- --run

echo ""
echo "======================================"
echo " DRIVER ERROR HANDLING FIX COMPLETE"
echo "======================================"
