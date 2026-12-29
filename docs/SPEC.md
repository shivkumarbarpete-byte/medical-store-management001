# Role
You are a senior full-stack engineer. Build a production-style management and ordering system for a real medical store business in India with 3 branches. I am a MERN developer. Explain each concept in simple Hinglish before writing code.

# Stack
- React (Vite), Node.js + Express, MongoDB + Mongoose (transactions on a replica set)
- JWT in httpOnly cookies, bcrypt, request validation (zod)
- Razorpay (test mode first), private file storage for prescriptions
- Jest + Supertest, deployable frontend and backend, secrets only in .env

# Roles
- Owner/Admin: all branches, staff, reports, settings
- Pharmacist: verify prescriptions, approve orders, dispense
- Staff: billing, purchase entry, packing
- Delivery person: only assigned deliveries
- Customer: search, order, pay, track
Every API must enforce role and branch access on the server.

# Data model
users, stores (address, drug licence no., GSTIN, pharmacist details, timings, delivery area), medicines (name, salt, manufacturer, form, strength, HSN, GST rate, schedule: none/H/H1/X, prescription required), batches (store, medicine, batch no., mfg, expiry, MRP, purchase price, quantity), suppliers, purchases, stockMovements, orders, payments, invoices, prescriptions, deliveries, h1Register, auditLogs.

# Flows
1. Store login: owner creates staff accounts; no public staff signup; rate limiting and password reset.
2. Purchase: supplier invoice -> batch entry -> stock increases -> movement logged.
3. Counter billing: search or barcode -> FEFO batch selection -> prescription details if required -> GST taken out of MRP (not added on top) -> invoice with licence no. -> stock decreases.
4. Online order: customer picks branch -> search -> cart -> upload prescription if required -> PLACED -> pharmacist APPROVES or REJECTS with reason -> payment link / COD -> PACKED -> OUT_FOR_DELIVERY -> DELIVERED. Also CANCELLED and REFUNDED. Reject invalid status jumps.
5. Payment: create Razorpay order on server, amount calculated on server, verify signature and webhook, handle duplicate webhooks, handle failure and refund. Never trust client prices.
6. Stock safety: reserve stock on approval inside a transaction, release on cancel or payment timeout, never go negative.
7. Delivery: assign delivery person, delivery area check, OTP confirmation, COD collection record.
8. Returns: returned stock is quarantined until a pharmacist decides.
9. Alerts: low stock, expiring in 90/60/30 days; expired batches can never be sold.
10. Reports: daily sales, profit, GST summary, expiry, H1 register export, supplier dues.

# Compliance rules
- Schedule H/H1/X: no sale without a valid prescription verified by a pharmacist.
- Schedule X: block from online ordering.
- H1 register: prescriber name and address, patient name, medicine, quantity, date; retain at least 3 years.
- Online sale rules in India are unsettled: keep a setting to turn online payment and delivery OFF, so orders work as requests only.
- Prescriptions are private data: no public URLs, access logged.
- GST rates and schedules must be editable data, not hardcoded.

# Extra (only after the core works)
WhatsApp order updates, refill reminders, customer credit (khata), prescription scan where AI only suggests and a pharmacist confirms.

# Quality bar
Layered structure (routes, controllers, services, models), central error handling, logs, pagination, indexes, mobile-friendly UI with Hindi-friendly labels, automatic backups, seed data with fake records only, README.

# Phases
1. Setup, auth, roles, branches
2. Medicines, purchases, batches, stock, alerts
3. Counter billing, invoices, H1 register
4. Customer ordering, prescription approval
5. Razorpay, delivery, refunds
6. Reports, tests, security review, deployment

# How to work
- Do ONE step at a time, then stop and wait for "next".
- Give complete working files with paths, not snippets.
- Give terminal commands one at a time.
- After each phase, give test steps and 5 interview questions.
- Ask me if a business rule is unclear; do not invent it.
Start with Phase 1, Step 1: explain the architecture and folder structure.
