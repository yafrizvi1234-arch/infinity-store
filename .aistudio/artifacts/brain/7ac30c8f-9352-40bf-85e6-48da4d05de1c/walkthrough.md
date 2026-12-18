# Security Summary

**Reviewed Files**: 22  
**Issues Resolved**: 6  

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Admin Account Provisioning | `src/middleware/auth.ts` | 57 | The first user to sign in when zero admin accounts existed was automatically granted the `admin` role without checking `ADMIN_EMAIL` or email verification. | High | Fixed | Removed arbitrary first-user auto-promotion and required both `decoded.email_verified === true` and an explicit match in the `ADMIN_EMAIL` server allowlist. |
| Demo vs Real Payment Isolation | `src/server/services/checkoutService.ts` | 321 | `online_demo` orders could be recorded as `paid` if live gateway keys existed, and demo orders still credited vendor payout balances and loyalty points. | High | Fixed | Blocked `online_demo` when live card gateways are active (unless `ALLOW_DEMO_PAYMENT=true`), forced `online_demo` orders to remain `demo_authorized`/`pending`, excluded them from vendor earnings, loyalty points, and admin revenue totals, and rejected admin attempts to mark demo orders as `paid`. |
| Unconfirmed Live Card Orders | `src/server/services/checkoutService.ts` | 339 | Configured card gateway orders were marked `paid` at order creation before signed webhook settlement. | High | Fixed | Set initial payment state for external card gateways (`stripe`, `paypal`, `sslcommerz`) to `awaiting_gateway` (`status: 'pending'`) so fulfillment only triggers upon signed webhook confirmation. |
| Payment Session Authorization | `src/server/routes/payments.ts` | 49 | `POST /api/payments/session` looked up orders by `orderNumber` without verifying account ownership or guest email, and webhooks accepted non-gateway provider strings. | Medium | Fixed | Verified owner `profileId` (or admin role) for registered orders, required matching `customerEmail` for guest orders, and rejected webhook calls targeting `online_demo`, `cod`, or `store_credit`. |
| Public Draft Product Exposure | `src/server/routes/store.ts` | 238, 388 | `GET /api/products/:slug` and `/api/products/compare` queried products without filtering by published visibility. | Medium | Fixed | Restricted both endpoints to `published` (or active `scheduled`) catalog items and applied rate limiting to coupon, gift card, and tracking lookups. |
| Upload Validation & Storage Readiness | `src/server/storage/objectStorage.ts` | 15 | File uploads relied solely on client MIME labels and wrote directly to ephemeral local disk routes without a persistent cloud storage adapter. | Medium | Fixed | Added magic-byte header validation for JPEG/PNG/WebP images, isolated `/uploads` static responses with `Content-Security-Policy: default-src 'none'`, and implemented an S3/GCS-compatible object storage adapter backed by `OBJECT_STORAGE_*` server environment variables. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/db/index.ts`, `src/server/payments/adapters.ts`, `vite.config.ts` | Database credentials, gateway secret keys, `ADMIN_EMAIL`, and object storage secrets remain strictly in server `process.env`; verified client bundle (`dist/assets/*`) contains zero secret identifiers or values. |
| Role-Based Access Control | `src/middleware/auth.ts`, `src/server/routes/admin.ts`, `src/server/routes/vendor.ts`, `src/server/routes/account.ts` | Customer, vendor, and admin routes enforce Firebase ID token verification plus PostgreSQL role/ownership checks (`profileId`, `vendorId`, `role === 'admin'`). |
| Database Queries | `src/server/services/checkoutService.ts`, `src/server/routes/*` | All PostgreSQL queries use parameterized Drizzle ORM bindings with positive-integer ID checks and transactional inventory updates (`stock >= quantity`). |
| Route-Level Bundle Splitting | `src/App.tsx`, `vite.config.ts` | Converted all page modules to `React.lazy` dynamic imports and separated React, Firebase, and icon vendor chunks, reducing the main entry shell JS to `117 KB`. |

## PoC Verification

### 1. Arbitrary First-User Admin Self-Promotion Blocked
| Field | Value |
|---|---|
| Issue Type | Broken Privilege Assignment |
| Impact | High |
| Affected File | `src/middleware/auth.ts:57` |
| Test Scenario | A newly registered non-allowlisted user signs in when no `ADMIN_EMAIL` match or verified claim exists. |

#### How It Was Fixed
`syncProfileFromToken` now computes `isAllowlistedAdmin` strictly from `decoded.email_verified === true` and `ADMIN_EMAIL`, assigning `initialRole = isAllowlistedAdmin ? 'admin' : 'customer'` with no fallback promotion when zero admins exist.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Firebase ID token reaches `requireAuth` (`src/middleware/auth.ts:98`) | Token verified by Firebase Admin SDK |
| 2 | `syncProfileFromToken` checks `decoded.email_verified === true` and `ADMIN_EMAIL` allowlist (`src/middleware/auth.ts:28-33`) | Non-allowlisted or unverified email evaluates `false` |
| 3 | `initialRole` resolves to `'customer'` (`src/middleware/auth.ts:69`) | **Handled Safely** — least-privilege role assigned |

**Fix Verified** — General customer accounts can never bootstrap into the `admin` role without verified inclusion in `ADMIN_EMAIL`.

---

### 2. Demo Payment Isolation & Spoofed Upload Bytes Rejection
| Field | Value |
|---|---|
| Issue Type | Payment State Separation & File Content Validation |
| Impact | High |
| Affected File | `src/server/services/checkoutService.ts:88`, `src/server/storage/objectStorage.ts:15` |
| Test Scenario | Submitting `POST /api/payments/webhook/online_demo`, attempting a fake PNG (`<svg onload=alert(1)>`) upload, or enabling `STRIPE_SECRET_KEY` while testing `isDemoCheckoutAllowed()`. |

#### Step-by-Step Trace (Observed Execution)
| Step | Command / Input | Observed Output |
|---|---|---|
| 1 | `POST /api/payments/webhook/online_demo` (`{"orderNumber":"INF-1","status":"paid"}`) | `400 {"error":"Webhooks are only supported for external payment gateways."}` |
| 2 | `POST /api/payments/webhook/stripe` (missing signature header) | `401 {"error":"Missing webhook signature header."}` |
| 3 | `saveUploadedImage` with base64 `<svg onload=alert(1)>` labeled `image/png` | Rejected with `INVALID_IMAGE_BYTES` before any file write |
| 4 | `isDemoCheckoutAllowed()` with `STRIPE_SECRET_KEY` set in env | Returns `false` (`hasLive: true, demoAllowed: false`) |

**Fix Verified** — Demo mode is strictly isolated from live revenue, vendor payouts, webhooks, and admin paid status, and spoofed image payloads are rejected before storage.
