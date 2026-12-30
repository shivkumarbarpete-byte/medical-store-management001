# Project Progress

## Current Status
- **Current Phase:** Delivery Flow (`delivery-flow` branch) — Backend, Frontend & Tests Implemented
- **Current Step:** Running `npm test` and `client` build verification

## Done
- Read `docs/SPEC.md` and inspected `legacy/index.html`.
- Created `docs/RULES.md` and `docs/PROGRESS.md`.
- **Phase 1 (Steps 1–8):** Completed & verified (**5/5** Jest + Supertest tests passing).
- **Phase 2 (Steps 1–7):** Completed & verified (**3/3** Jest + Supertest tests passing).
- **Phase 3 (Steps 1–5):** Completed & verified (**5/5** Jest + Supertest tests passing).
- **Phase 4 (Steps 1–6):** Completed & verified (**4/4** Jest + Supertest tests passing; **17/17** total).
- **Delivery Flow (`delivery-flow` branch):**
  - Added `deliveryPersonId`, `assignedAt`, `deliveryOtpHash`, `deliveryOtpCipher` (AES-256-GCM encrypted, decrypted only for the order's customer), `deliveryOtpAttempts`, `deliveryOtpExpiresAt`, `codCollectedAmount`, `codCollectedAt`, `deliveredAt` to `Order.model.js`.
  - Implemented `delivery.service.js`, `delivery.validator.js`, `delivery.controller.js`, `delivery.routes.js` (same-branch assignment check, delivery-person isolation, 6-digit OTP with max 5 attempts, COD collection record, and atomic stock deduction on `DELIVERED`).
  - Updated `StoreOrdersPage.jsx`, `CustomerOrderPage.jsx`, `DashboardPage.jsx`, `App.jsx`, and added `DeliveryPage.jsx` (30s auto-refresh).
- **Delivery UX Fix (`fix-delivery-ux` branch):**
  - Added clear empty-delivery-partner alert (with Owner link to `/owner/staff`) on `StoreOrdersPage.jsx`.
  - Added `Meri Assigned Deliveries` list directly on `DashboardPage.jsx` for `Delivery` role.
  - Added `delivery-persons` branch-scoping & role access assertions in `delivery.test.js`.

## Done
- Read `docs/SPEC.md` and inspected `legacy/index.html`.
- Created `docs/RULES.md` and `docs/PROGRESS.md`.
- **Phase 1 (Steps 1–8):** Completed & verified (**5/5** Jest + Supertest tests passing).
- **Phase 2 (Steps 1–7):** Completed & verified (**3/3** Jest + Supertest tests passing).
- **Phase 3 (Steps 1–5):** Completed & verified (**5/5** Jest + Supertest tests passing; **13/13** total).
- **Phase 4 — Step 1:** Created `Prescription` (private `storageKey`, no public URL) and `Order` (strict `ALLOWED_TRANSITIONS` state machine, `isRequestOnly`, `reservedBatches`, `reservationExpiresAt`) models.
- **Phase 4 — Step 2:** Implemented private prescription upload (`multer`, 5 MB limit, MIME + magic-byte validation, `private_uploads/prescriptions/`) and protected access-logged download endpoint (`AuditLog` `PRESCRIPTION_ACCESSED`).
- **Phase 4 — Step 3:** Implemented `order.service.js` (Schedule X online block, Owner request-only toggle, strict state machine, FEFO stock reservation on `APPROVED`, and stock release on `CANCELLED` or reservation timeout).
- **Phase 4 — Step 4:** Created `order.validator.js`, `order.controller.js`, and `order.routes.js` (customer order routes + branch-scoped store order management routes).
- **Phase 4 — Step 5:** Created mobile-friendly, Hindi-friendly `CustomerOrderPage.jsx` and `StoreOrdersPage.jsx` in `client/`.
- **Phase 4 — Step 6:** Created `order.test.js` (Jest + Supertest) testing Schedule X blocking, private prescription magic bytes/IDOR/audit logs, strict state machine, stock reservation on approval, release on cancel/timeout, and Owner request-only toggle.

## Pending
### Phase 4: Customer Ordering & Prescription Approval
- [x] Step 1: `Prescription` & `Order` models with strict state machine
- [x] Step 2: Private prescription upload (`multer`), file type/size validation, and access-logged download endpoint
- [x] Step 3: Order placement (Schedule X block, Owner request-only toggle) & Pharmacist approval/cancel/timeout stock reservation inside transactions
- [x] Step 4: Order controllers & routes (Customer + branch-scoped Pharmacist/Staff)
- [x] Step 5: Mobile-friendly & Hindi-friendly Customer Ordering + Pharmacist Approval UI (`client/`)
- [x] Step 6: Jest + Supertest tests (state transitions, Schedule X, private prescription, reservation/release) + test steps + 5 interview questions

## Pending
### Phase 3: Counter Billing, Invoices, H1 Register
- [x] Step 1: `Invoice` and `H1Register` models
- [x] Step 2: Counter Billing service (FEFO, expiry block, atomic non-negative stock guard excluding reserved stock, MRP-inclusive GST math, pharmacist verification, H1 register)
- [x] Step 3: Billing, Invoices & H1 Register controllers, routes & validators
- [x] Step 4: Frontend (`client/`) Counter Billing & H1 Register UI
- [x] Step 5: Jest + Supertest tests (FEFO, expiry, GST math, concurrent billing, prescription checks) + test steps + 5 interview questions

## Pending
### Phase 2: Medicines, Suppliers, Purchases, Batches, StockMovements, Alerts
- [x] Step 1: Editable `TaxScheduleConfig`, `Medicine`, and `Supplier` models
- [x] Step 2: `Batch`, `Purchase`, and `StockMovement` models with FEFO & alert indexes
- [x] Step 3: Tax/Schedule config, Medicine, and Supplier services, controllers & routes (with pagination)
- [x] Step 4: Purchase entry service (ACID transaction: batch stock increase + movement log + supplier due)
- [x] Step 5: Batches listing & Alerts service (low stock + 90/60/30 day expiry + expired)
- [x] Step 6: Frontend (`client/`) UI for Phase 2
- [x] Step 7: Jest + Supertest tests for Phase 2 + test steps + 5 interview questions

### Future Phases
- [ ] Phase 2: Medicines, purchases, batches, stock, alerts
- [ ] Phase 3: Counter billing, invoices, H1 register
- [ ] Phase 4: Customer ordering, prescription approval
- [ ] Phase 5: Razorpay, delivery, refunds
- [ ] Phase 6: Reports, tests, security review, deployment

## Decisions
- **Stack:** React (Vite) in `client/`, Node.js + Express in `server/`, MongoDB + Mongoose with Replica Set (required for multi-document ACID transactions).
- **Auth:** JWT stored in `httpOnly` cookies + `bcrypt` password hashing + double-submit CSRF protection (`X-CSRF-Token`) + `zod` request validation.
- **Branch Access:** `User.assignedStores` (`[ObjectId]`) for `Pharmacist`, `Staff`, and `Delivery` (Owner can assign 1 or multiple branches). `Owner` has access to all branches. Server enforces role AND branch access on every branch-scoped request.
- **Password Reset:** Token stored hashed in DB, with expiry and single-use flag. Reset link logged to console ONLY in `development` mode (never in `production`).
- **Branches:** Pooja Medical (Chicholidhana, timings: `"TBD"`), Pooja Medical (Rambha, timings: `"9:00 AM – 8:00 PM"`), Shree Shyam Medical (Chandu, timings: `"9:00 AM – 8:00 PM"`) — all in Betul, MP. Drug licence no., GSTIN (clearly marked editable placeholders), and timings editable by Owner via settings.

## How to Run
1. Copy `server/.env.example` to `server/.env` and set a strong `JWT_ACCESS_SECRET` (min 32 chars) and your MongoDB Replica Set URI (`?replicaSet=rs0`).
2. Install server dependencies:
   ```powershell
   cd server; npm install
   ```
3. Start backend dev server (after Steps 3–5): `npm run dev`
