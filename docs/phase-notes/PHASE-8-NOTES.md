# PHASE 8 NOTES: Inpatient admission, delivery, operation theatre (OT)

## 1. Summary

**Built and unit-tested:**
- **Models (`src/lib/models/`):** `Ward`, `Bed`, `Admission`, `DeliveryRecord`, `OtBooking` — all spread `tenantFields` and start every index with `{ clinicId: 1, ... }`.
- **Pure calculation & config (`src/lib/inpatient/`):**
  - `calc.js`: `computeSegmentDays`, `buildBedStayCharges` (both `calendar_night` in Asia/Dhaka and `per_24h` with configurable grace minutes, minimum 1 day, transfer splits without same-day double-charging), `calcFinalBill` (using `percentOf` from `src/lib/money.js`, integer paisa, due/refund calculation, `service` items and total-capped advance payments for Phase 4's `createInvoice`), `timesOverlap` for OT room slot conflicts.
  - `settings.js`: `moduleSettings.inpatient` defaults (`bedBillingMode`, `per24hGraceMinutes`, `requireDiscountDoctor`, `deliveryPackages`, `birthFormHeader`, `birthFormFooter`).
  - `template-default.js`: registers `DocTemplate` default for type `discharge`.
- **Single Billing Seam (`src/lib/inpatient/final-bill.js`):** imports `createInvoice` from `../billing/service.js` ONLY in this file (dynamic import so it builds without Phase 4, and exposes `setFinalBillCreator`/`resetFinalBillCreator` for tests).
- **Server services (`service.js`, `delivery-service.js`, `ot-service.js`):** atomic bed occupancy via `scoped(Bed, clinicId).findOneAndUpdate({ _id, active: true, status: "available" }, ...)` so parallel double-booking is impossible; advance deposits with receipt print; manual charges editable/deletable only before discharge; bed transfer with history & old bed marked `cleaning`; discharge preview + confirm creating final invoice through the seam, marking bed `cleaning`, writing audit, and emitting `admission.discharged`; DeliveryRecord with babies & delivery packages feeding admission charges + printable birth form with statutory registration notice; OT booking calendar with room/time overlap check & OT charge feeding admission.
- **Module dependency enforcement (`src/lib/inpatient/route.js`):** `delivery` routes/pages require both `inpatient` and `delivery`; `ot` routes/pages require both `inpatient` and `ot`; returns 404 when a required module or dependency is off.

**Not verified in this sandbox (no network / MongoDB / `node_modules`):**
- `npm install`, `npm run build`, `npm run dev`, browser UI walkthrough, and live MongoDB execution of `tests/integration/inpatient-flow.test.mjs` were **not run** (see section 7).

## 2. Files added and modified

### Added (54 files)
- **Models (5):** `src/lib/models/Ward.js`, `Bed.js`, `Admission.js`, `DeliveryRecord.js`, `OtBooking.js`
- **Validators (1):** `src/lib/validators/inpatient.js`
- **Library (`src/lib/inpatient/`, 10):** `constants.js`, `calc.js`, `settings.js`, `template-default.js`, `serialize.js`, `final-bill.js`, `route.js`, `service.js`, `delivery-service.js`, `ot-service.js`
- **API routes (16):**
  - `src/app/api/v1/inpatient/wards/route.js`, `wards/[id]/route.js`
  - `src/app/api/v1/inpatient/beds/route.js`, `beds/[id]/route.js`
  - `src/app/api/v1/inpatient/admissions/route.js`, `admissions/[id]/route.js`, `admissions/[id]/advances/route.js`, `admissions/[id]/charges/route.js`, `admissions/[id]/transfer/route.js`, `admissions/[id]/discharge/route.js`
  - `src/app/api/v1/inpatient/template/route.js`
  - `src/app/api/v1/settings/inpatient/route.js`
  - `src/app/api/v1/delivery/route.js`, `delivery/[id]/route.js`
  - `src/app/api/v1/ot/route.js`, `ot/[id]/route.js`
- **Pages (12):**
  - `src/app/dashboard/inpatient/page.jsx`, `wards/page.jsx`, `new/page.jsx`, `[id]/page.jsx`, `[id]/advances/[receiptNo]/print/page.jsx`, `[id]/discharge/print/page.jsx`
  - `src/app/dashboard/settings/inpatient/page.jsx`
  - `src/app/dashboard/delivery/page.jsx`, `new/page.jsx`, `[id]/print/page.jsx`
  - `src/app/dashboard/ot/page.jsx`, `new/page.jsx`
- **Components (`src/components/inpatient/`, 7):** `WardBedManager.jsx`, `AdmissionForm.jsx`, `AdmissionActions.jsx`, `InpatientSettingsForm.jsx`, `DeliveryForm.jsx`, `OtBookingForm.jsx`, `OtRowActions.jsx`
- **Tests (3):** `tests/unit/inpatient-calc.test.mjs`, `tests/unit/inpatient-misc.test.mjs`, `tests/integration/inpatient-flow.test.mjs`
- **Notes (1):** `docs/phase-notes/PHASE-8-NOTES.md`

### Modified (3 shared files only — strictly within Contract §4)
- `src/lib/nav.config.js`
- `src/lib/permissions.js`
- `README.md`

## 3. Shared edits (exact before / after)

**`src/lib/nav.config.js`** (`NAV_ITEMS` and `SETTINGS_LINKS`, only `built` flipped):
```diff
-  { id: "inpatient",    href: "/dashboard/inpatient",    label: "ভর্তি",          module: "inpatient", permission: "inpatient.view",  built: false },
-  { id: "delivery",     href: "/dashboard/delivery",     label: "ডেলিভারি",       module: "delivery",  permission: "delivery.view",   built: false },
-  { id: "ot",           href: "/dashboard/ot",           label: "OT",             module: "ot",        permission: "ot.view",         built: false },
+  { id: "inpatient",    href: "/dashboard/inpatient",    label: "ভর্তি",          module: "inpatient", permission: "inpatient.view",  built: true },
+  { id: "delivery",     href: "/dashboard/delivery",     label: "ডেলিভারি",       module: "delivery",  permission: "delivery.view",   built: true },
+  { id: "ot",           href: "/dashboard/ot",           label: "OT",             module: "ot",        permission: "ot.view",         built: true },
```
```diff
-  { id: "inpatient",        href: "/dashboard/settings/inpatient",        label: "ভর্তি/বেড নীতি",      module: "inpatient", permission: "settings.manage", built: false },
+  { id: "inpatient",        href: "/dashboard/settings/inpatient",        label: "ভর্তি/বেড নীতি",      module: "inpatient", permission: "settings.manage", built: true },
```

**`src/lib/permissions.js`** (append-only grants in `ROLE_PERMISSIONS`, nothing removed/renamed):
```diff
   receptionist: [
     "dashboard.view", "patients.*", "doctors.view", "tests.view",
     "opd.*", "billing.view", "billing.create", "billing.print",
+    "inpatient.view", "inpatient.write",
   ],
   cashier: [
     "dashboard.view", "patients.*", "doctors.view", "tests.view",
     "billing.view", "billing.create", "billing.pay", "billing.print", "accounts.cashClose",
+    "inpatient.view",
   ],
   doctor: [
     "dashboard.view", "patients.view", "opd.view", "opd.update", "lab.view", "lab.approve",
-    "inpatient.view", "inpatient.write", "delivery.*",
+    "inpatient.view", "inpatient.write", "delivery.*", "ot.view", "ot.manage",
   ],
-  accountant: ["dashboard.view", "billing.view", "accounts.*", "referral.*", "analytics.view"],
+  accountant: ["dashboard.view", "billing.view", "accounts.*", "referral.*", "analytics.view", "inpatient.view"],
-  nurse: ["dashboard.view", "patients.view", "inpatient.*", "delivery.view"],
+  nurse: ["dashboard.view", "patients.view", "inpatient.*", "delivery.view", "delivery.write", "ot.view"],
```

**`README.md`**: appended `## ফেজ ৮: ভর্তি, প্রসূতি/ডেলিভারি ও অপারেশন থিয়েটার (OT)` section at the end.

No edits to `src/lib/events/register.js`, `package.json`, `.env.example`, or any test file outside Phase 8.

## 4. New dependencies and env vars

None added. No new env vars.

## 5. Permissions, events, routes/pages

- **Permissions used:** `inpatient.view`, `inpatient.write`, `inpatient.manage`, `delivery.view`, `delivery.write`, `ot.view`, `ot.manage`, `settings.manage`.
- **Events emitted:** `admission.discharged` with payload `{ ctx, admission, invoice }` per Contract §6. No events handled.
- **Settings key:** `inpatient` (`GET/PATCH /api/v1/settings/inpatient`, page `/dashboard/settings/inpatient`).
- **DocTemplate type:** `discharge` (`GET/POST /api/v1/inpatient/template`).
- **Audit actions:** `ward.create|update|delete`, `bed.create|update`, `admission.create|update|advance|charge_add|charge_update|charge_delete|transfer|discharge`, `delivery.create|update`, `ot.create|update`, plus `settings.update` / `template.save`.

## 6. Contract deviations and requests to other phases

- **Deviations:** None on contract fields, signatures, or shared-file rules. Additive fields on `Admission` (`admissionNo`, `bedLabel`, `dailyCharge`, `provisionalDiagnosis`, `guardian`, `bedBillingMode`, `dischargeSummary`, `discount`, `finalBillSummary`, `finalInvoiceNo`) support the full PLAN §6.8 workflow without altering any §5.6 field.
- **Note for Integrator / Phase 4 wiring:**
  - `src/lib/inpatient/final-bill.js` dynamically imports `../billing/service.js` and calls `createInvoice(ctx, payload)` with `service` items and `payments` capped at `bill.total` (so Phase 4's overpayment guard never rejects when advances exceed the final bill; excess is recorded as `finalBillSummary.refundDue`).
  - Phase 4's `createInvoice` enforces `billing.discount` when `discountPercent > 0`. If a `nurse` (who has `inpatient.manage` via `inpatient.*` but not `billing.discount`) discharges a patient with `discountPercent > 0`, Phase 4 will reject unless `discountPercent === 0` or the user is `clinic_admin` (which has `*`). That matches the billing discount policy.
  - Note that `inpatientRoute` returns HTTP `404` when a required module (`inpatient`, `delivery`, `ot`) is disabled.

## 7. What was actually run, and results

| Check | Result |
|---|---|
| `npm test` (`node tests/run-unit.mjs`) | **105 pass, 0 fail** (90 baseline + 15 new Phase 8 unit tests) |
| `node --check` on all `.js`/`.mjs` files | **Pass (0 errors)** |
| Static import resolution & route/client/model checks | **Pass (0 unresolved imports, 0 bad route exports, 0 client-boundary violations, all 5 new models have `tenantFields` + `clinicId: 1` indexes)** |
| `npm install` | **Not run** (no network in sandbox) |
| `npm run build` | **Not run** (`next` not installed without `npm install`) |
| `npm run test:integration` (`tests/integration/inpatient-flow.test.mjs`) | **Not run against MongoDB** (no MongoDB / `mongoose` in sandbox); syntax-checked with `node --check`. Run with `MONGODB_URI_TEST=... npm run test:integration` after `npm install`. |
| Browser / `npm run dev` walkthrough | **Not run** |

## 8. Known issues

- Everything listed as "Not run" in section 7 must be executed in a full Node + MongoDB environment (`npm install`, `npm test`, `npm run build`, `MONGODB_URI_TEST=... npm run test:integration`).
- If advances exceed the final bill (`refundDue > 0`), the excess refund is recorded on `Admission.finalBillSummary.refundDue` and noted on the final invoice; cash refund disbursement at the counter is handled manually.
- DeliveryForm currently captures one baby inline per submit (the model & API support `babies[]` up to 6 for twins/multiples).
