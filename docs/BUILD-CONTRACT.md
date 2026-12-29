# BUILD CONTRACT: read this fully before any task

This repo is a multi-tenant Diagnostic Center / Clinic management SaaS (Next.js App Router, JavaScript/JSX, HeroUI + Tailwind v3, MongoDB/Mongoose, Better Auth). Several phases are built **in parallel in separate sessions** from the same baseline and merged later by an integrator. This contract makes the merge predictable. Follow it exactly. When the contract and your own idea differ, the contract wins; if you believe the contract is wrong, say so in your notes, but still follow it.

Also read `docs/PLAN.md` (product plan) and `CLAUDE.md` (project rules).

---

## 1. Product scope (decisions already made)

- **Management system only.** No public website, no online booking, no patient portal. Clinic hosts redirect to `/login` or `/dashboard`.
- UI language: **Bangla first** (labels, messages, errors). Code, identifiers and comments may be English or Bangla.
- Currency BDT. **All money is integer paisa** in DB, API, and logic. Convert to/from taka only at the UI edge with `src/lib/money.js` (`takaToPaisa`, `formatBDT`, `paisaToTakaString`). Never use floats for money.
- Percentages (discount, tax, commission) may have up to 2 decimals. Always compute with `percentOf(amountPaisa, percent)` from `src/lib/money.js` (round half up, integer math). Never reimplement percentage math.
- Dates are `YYYY-MM-DD` strings in **Asia/Dhaka**. Use `todayDhaka()` from `src/lib/opd/dates.js`. Never use the server's local timezone.
- Discounts are **percent-based** and **always attributed to the doctor who wrote them** (`discountDoctorId`).
- Every invoice prints **2 copies**: Customer Copy and Office Copy.
- Each module is switchable per clinic (`clinic.modules.<key>`), off by default. Pages and APIs of a module must return 404/403 when the module is off.
- Never fork code per clinic. Differences come from clinic config only.

## 2. Non-negotiable engineering rules

1. **Tenant isolation.** All clinic data goes through `scoped(Model, clinicId)` (`src/lib/db/scoped.js`). Never call `Model.find/updateOne/...` directly on a tenant model. Every tenant model spreads `tenantFields` and has `{ clinicId: 1, ... }` as the first part of every index. Add an integration test per new model/route group proving clinic A cannot read or write clinic B.
2. **Guards in this order:** session -> clinicId match -> `requireModule` -> `requirePermission`. API routes use `clinicRoute(permission, handler)` from `src/lib/tenant/route.js`; pages use `requireClinicPage({ permission })` from `src/lib/tenant/page-guards.js`.
3. **Next.js `route.js` files may export only HTTP handlers** (`GET`, `POST`, `PATCH`, `DELETE`...). Shared helpers go in `src/lib`.
4. **Files under `src/lib` that are unit-tested must be pure**: relative imports with `.js` extension, no `@/` alias, no `next/*`, no DB. Put DB/server logic in separate files (`service.js`). Unit tests use `node:test` in `tests/unit/<name>.test.mjs`.
5. Validate all API input with `zod` (`src/lib/validators/<module>.js`). Return errors via `AppError` helpers (`src/lib/errors.js`) so `apiRoute` formats them.
6. Client components never import server-only modules (models, `db/connect`, `tenant/context|guards|resolve`, `auth.js`).
7. Do not add dependencies unless the phase prompt allows it. If you must, list them in your notes with the reason. No UI library other than HeroUI + Tailwind classes already used in the repo.
8. Every state-changing action on money, invoices, lab results, admissions, or settings calls `writeAudit` (see section 3).
9. Do not rewrite or reformat existing files. Make the smallest possible edits to shared files (section 4).
10. Honesty: in your notes state exactly what you ran (`npm install`, `npm test`, `npm run build`, integration tests) and what you could not run. Do not claim success for steps you did not run.

## 3. Extension points provided by the baseline

| Need | Use | Location |
|---|---|---|
| Unit tests | `npm test` runs every `tests/unit/*.test.mjs` automatically. Do not edit package.json scripts | `tests/run-unit.mjs` |
| Integration tests | `tests/integration/*.test.mjs`, run with `MONGODB_URI_TEST=... npm run test:integration` | |
| Sidebar/nav | Every future page is pre-declared with `built: false`. Flip `built: true` for yours (and fix `href` if your final route differs). Settings sub-pages (`/dashboard/settings/<key>`) are pre-declared in `SETTINGS_LINKS` in the same file: flip those too; the settings page renders them as links. To add an entry, append only at the end of its group | `src/lib/nav.config.js` (`NAV_ITEMS`, `SETTINGS_LINKS`, pure `visibleNav(clinic, role)`, `visibleSettingsLinks`) |
| Events | `on(name, handler)`, `await emit(name, payload)`. Handlers must be idempotent and must not throw; `emit` catches and logs handler errors. Register your handler module by appending ONE import line to `register.js` | `src/lib/events/index.js`, `src/lib/events/register.js` |
| Audit | `await writeAudit(ctx, { action, entity, entityId, before, after, note })` | `src/lib/audit.js`, model `AuditLog` |
| Document templates | model `DocTemplate { clinicId, type, version, active, config }`; `getActiveTemplate(clinicId, type)` returns the active config or the registered default; `saveTemplateVersion(ctx, type, config)` creates a new version and deactivates the old. Register your default with `registerTemplateDefault(type, config)` in your own module file. Types: `invoice`, `labReport`, `appointmentSlip`, `discharge` | `src/lib/templates/service.js` |
| Per-module settings | `getModuleSettings(clinicId, key, defaults)`, `saveModuleSettings(ctx, key, values)`; stored in `Clinic.moduleSettings.<key>`. Each phase owns its key and exposes `/api/v1/settings/<key>` plus a page `/dashboard/settings/<key>`. Do not touch `SettingsForm` | `src/lib/settings/module-settings.js` |
| Counters | `nextSequence(clinicId, key)`, `allocateWithLimit(clinicId, key, max)` | `src/lib/db/counter.js` |
| Percent math | `percentOf(amountPaisa, percent)` | `src/lib/money.js` |
| Print pages | Browser print with `@page` CSS. See `src/app/dashboard/appointments/[id]/print/page.jsx` for the pattern (hide chrome with `.no-print`) | |
| API client | `apiFetch(url, { method, body })` returns `{ ok, data, error }` | `src/lib/client-api.js` |
| Phone/age/date helpers | `normalizeBdPhone`, `formatAge`, `todayDhaka`, `addDays`, `formatDateBn`, `formatPatientNo` | `src/lib/patients/*`, `src/lib/opd/dates.js` |

## 4. Shared files: allowed edits only

You may edit these shared files, and only as described. List every shared edit with the exact lines in your notes.

- `src/lib/nav.config.js`: flip `built` flags of your own items (in `NAV_ITEMS` and `SETTINGS_LINKS`).
- `src/lib/events/register.js`: append `import "../<yourmodule>/handlers.js";` lines.
- `src/lib/permissions.js`: append permission strings to existing roles in `ROLE_PERMISSIONS` only if a needed permission is missing. Do not remove or rename any.
- `package.json`: add allowed dependencies only.
- `.env.example`: append new variables.
- `README.md`: append a section for your phase at the end.

Everything else must be **new files** in your own folders:
`src/lib/<module>/`, `src/lib/models/<YourModels>.js`, `src/lib/validators/<module>.js`, `src/components/<module>/`, `src/app/dashboard/<module>/`, `src/app/api/v1/<module>/`, `tests/unit/<module>-*.test.mjs`, `tests/integration/<module>-*.test.mjs`.

Never edit another phase's files. If you need a change there, describe it in your notes under "Requests to other phases".

## 5. Data contracts

Common fields on every tenant document: `clinicId` (ObjectId), `createdAt`, `updatedAt`, usually `createdBy` (user id string).

### 5.1 Existing (already in baseline: do not change)

- **Clinic**: `modules{opd,tests,billing,referral,lab,accounts,inpatient,delivery,ot,sms,analytics}`, `settings{currency,invoicePrefix,taxPercent,printSize,patientPrefix}`, `theme{logo,primaryColor,headerText,footerText}`, `contact{phone,email,address}`, `moduleSettings{}`.
- **Doctor**: `name, degrees, specialty, phone, photo, visitFee(paisa), schedule[{day,start,end,maxSerial}], leaves[{date,reason}], active, sortOrder`.
- **Patient**: `patientNo, patientSeq, name, age, ageUnit(year|month|day), gender(male|female|other), phone, address, guardianName, bloodGroup, notes`.
- **Test**: `code(UPPER), name, category, price(paisa), sampleType, preparation, reportTime, active, masterId`.
- **TestPackage**: `name, description, testIds[], price(paisa), active`.
- **Appointment**: `doctorId, patientId, date, slotStart, slotEnd, serialNo, status(booked|arrived|seen|cancelled|no_show), fee(paisa), patientName, patientNo, patientPhone, doctorName, notes, cancelReason`.
- **Counter**: `key, seq`.

### 5.2 Billing (owner: Phase 4)

**Invoice**
```
invoiceNo        "FDC-2026-000123"  (prefix = clinic.settings.invoicePrefix, Dhaka year, counter key "invoice:<year>")
invoiceSeq       number
patientId        ObjectId
patient          { patientNo, name, age, ageUnit, gender, phone }       // snapshot
appointmentId    ObjectId | null
items[]          { type: 'test'|'package'|'visit'|'service',
                   refId, code, name, qty (default 1), unitPrice, amount,
                   tests[] { testId, code, name } }                      // tests only for type test|package (package expands to its tests)
subtotal         number (paisa)
discount         { percent, amount, doctorId, doctorName, reason, approvedBy, approvedByName }   // percent 0 => no discount; doctorId required when percent>0 (policy)
tax              { percent, amount }
total            number
paid             number   // sum of payments minus refunds
due              number   // total - paid  (>= 0)
referrer         { referrerId, name, type } | null
status           'active' | 'cancelled'
locked           true    // items/prices are immutable after creation
templateVersion  number
printCount       number
note             string
createdBy, createdByName
```
Calculation (pure, `src/lib/billing/calc.js`, `calcInvoice({ items, discountPercent, taxPercent })`):
`subtotal = sum(unitPrice*qty)`; `discountAmount = percentOf(subtotal, discountPercent)`; `taxable = subtotal - discountAmount`; `taxAmount = percentOf(taxable, taxPercent)`; `total = taxable + taxAmount`.

**Payment** `{ invoiceId, type:'payment'|'refund', amount, method:'cash'|'bkash'|'nagad'|'card'|'bank', txnRef, note, receivedBy, receivedByName, date (Dhaka YYYY-MM-DD), counterId? }`
**Adjustment** `{ invoiceId, type:'refund'|'cancel'|'correction', amount, reason, by, byName }`

Billing settings (`moduleSettings.billing`, defaults): `{ requireDiscountDoctor:true, maxDiscountPercent:20, maxPercentByRole:{ receptionist:5, cashier:5, clinic_admin:100 }, approvalRoles:['clinic_admin'], printCopies:['customer','office'], copyLayout:'two-on-one-page' }`.

Service functions exported by `src/lib/billing/service.js` (server; `ctx` = result of `requireClinicContext()`):
```
createInvoice(ctx, { patientId, appointmentId?, items:[{ type, refId?, name?, unitPrice?, qty? }],
                     discountPercent?, discountDoctorId?, discountReason?, referrerId?,
                     payments?:[{ amount, method, txnRef? }], note? })  -> Invoice
   prices for test/package/visit come from the DB at creation time; 'service' items carry name+unitPrice (used by inpatient).
addPayment(ctx, invoiceId, { amount, method, txnRef?, note? })          -> { invoice, payment }
cancelInvoice(ctx, invoiceId, reason)                                    -> Invoice
refundPayment(ctx, invoiceId, { amount, method, reason })                -> { invoice, payment }
```
HTTP API (all under `/api/v1/invoices`): `GET` list/search, `POST` create, `GET /[id]`, `POST /[id]/payments`, `POST /[id]/cancel`, `POST /[id]/refund`, `POST /[id]/print-log`.

### 5.3 Referral and accounts (owner: Phase 5)

- **Referrer** `{ name, phone, type:'doctor'|'agent'|'pro', doctorId?, active, commissionRule:{ defaultPercent, byCategory:[{category,percent}], byTest:[{testId,percent}], flat:[{testId,amount}] } }`
- **Commission** `{ invoiceId, invoiceNo, referrerId, referrerName, base, discountDeduction, amount, status:'due'|'paid'|'void', payoutId?, date }`
- **CommissionPayout** `{ referrerId, amount, method, note, date, commissionIds[] }`
- **Expense** `{ category, amount, method, date, note, createdByName }`, **CashClosing** `{ date, counterId, expected, counted, difference, byName, note }`, **Reconciliation** `{ date, checks[{name,ok,expected,actual,diff}], status }`
- API consumed by Phase 4's picker: `GET /api/v1/referrers?active=1` returns `{ ok, referrers:[{ id, name, type }] }`. Phase 4 must hide the picker if this call returns 403/404.
- Settings `moduleSettings.commission` defaults: `{ commissionOn:'net'|'gross' (default 'net'), discountBorneBy:'clinic'|'doctor'|'shared' (default 'clinic'), doctorSharePercent:50 }`. If `discountBorneBy` is `doctor`/`shared`, the doctor named in `invoice.discount.doctorId` carries that share of `invoice.discount.amount`, deducted from that doctor's commission/payable.
- Handles events `invoice.created`, `invoice.cancelled`, `payment.refunded` (idempotent by invoiceId).

### 5.4 Lab (owner: Phase 6)

- **TestTemplate** `{ testId, parameters:[{ key, name, unit, type:'number'|'text'|'select', options?, refRanges:[{ gender?, minAgeYears?, maxAgeYears?, low?, high?, text? }], criticalLow?, criticalHigh? }] }`
- **LabOrder** `{ invoiceId, invoiceNo, patientId, patient{...snapshot}, testId, testCode, testName, status:'ordered'|'sample_collected'|'processing'|'result_entered'|'approved'|'delivered', sampleBarcode, results[{ key, name, value, unit, flag:'N'|'H'|'L'|'C' , range }], enteredBy, approvedBy, approvedAt, currentVersion }`
- **LabReportVersion** `{ labOrderId, version, results, approvedBy, approvedAt, reason, snapshot }`: approved versions are immutable; correction = new version with a reason.
- Created by an `invoice.created` handler (one LabOrder per test in `invoice.items[].tests`, idempotent on `invoiceId+testId`). Emits `lab.report_approved`.
- Settings `moduleSettings.lab`: `{ requireSeparateApprover:true, blockReportIfDue:false }`.
- Report print uses `DocTemplate` type `labReport`.

### 5.5 SMS, analytics, audit UI (owner: Phase 7)

- **SmsLog** `{ to, template, body, status, providerRef, cost }`, **SmsCreditLedger** `{ delta, balanceAfter, reason }`. Provider interface in `src/lib/sms/providers/<name>.js`: `send({ to, text }) -> { ok, providerRef, error }`. Settings `moduleSettings.sms`.
- Handles events: `appointment.created`, `lab.report_approved`, optional due reminders.

### 5.6 Inpatient, delivery, OT (owner: Phase 8)

- **Ward**, **Bed** `{ wardId, number, type, dailyCharge, status:'available'|'occupied'|'cleaning' }`, **Admission** `{ patientId, patient{...}, bedId, doctorId, admittedAt, dischargedAt, status:'admitted'|'discharged'|'referred'|'expired'|'lama', advances[{amount,method,date,byName}], charges[{date,type,name,amount,qty}], transfers[], note, finalInvoiceId }`, **DeliveryRecord**, **OtBooking**.
- Final bill is created with Phase 4's `createInvoice` (service items; advances passed as `payments`). Emits `admission.discharged`.
- Settings `moduleSettings.inpatient`.

### 5.7 Subscription and operations (owner: Phase 9)

- **SubscriptionPayment** `{ clinicId, amount, method, periodStart, periodEnd, note, receivedBy }`. Super-admin only (no `clinicId` scoping by clinic users).

## 6. Events (payloads)

All payloads include `ctx = { clinicId, clinic, user }`.
- `appointment.created` `{ ctx, appointment }`
- `appointment.status_changed` `{ ctx, appointment, from, to }`
- `invoice.created` `{ ctx, invoice }`
- `payment.received` `{ ctx, invoice, payment }`
- `invoice.cancelled` `{ ctx, invoice, reason }`
- `payment.refunded` `{ ctx, invoice, payment }`
- `lab.report_approved` `{ ctx, labOrder, version }`
- `admission.discharged` `{ ctx, admission, invoice }`

Baseline emits the `appointment.*` events. Phase 4 emits the invoice/payment events. Phase 6 emits `lab.*`. Phase 8 emits `admission.discharged`. If you consume an event from a phase that is not merged yet, write your handler against the payload above and test it with fixtures.

## 7. Permissions

Existing roles and grants are in `src/lib/permissions.js`. Permission strings per module:
`opd.view|book|update`, `billing.view|create|pay|print|reprint|refund|cancel|discount`, `referral.view|manage|pay`, `accounts.view|manage|cashClose`, `lab.view|entry|approve|print`, `inpatient.view|write|manage`, `delivery.view|write`, `ot.view|manage`, `sms.view|manage`, `analytics.view`, `settings.manage`, `staff.manage`. `clinic_admin` has `*`. Append missing grants for non-admin roles in `permissions.js` (e.g. cashier gets `billing.pay`) and mention them in notes.

## 8. UI conventions

- Server pages: `requireClinicPage({ permission })`, query with `scoped(...)`, pass JSON-safe data (`JSON.parse(JSON.stringify(...))`) to client components.
- Lists are server-rendered tables styled like `src/app/dashboard/tests/page.jsx` (white panel, `border-default-200`, `rounded-medium`, Bangla headers, empty-state message, pagination for >50 rows).
- Forms are client components using HeroUI `Input/Button/Switch` and `apiFetch`; show API errors verbatim in a red `role="alert"` line.
- Show money with `formatBDT`, dates with `formatDateBn`, ages with `formatAge`.
- Print pages hide chrome with `no-print`, set `@page` size from settings, and look right on A4, A5, 80 mm, 58 mm.
- Every list has search/filter that matches how staff work at a counter (by invoice no, phone, patient no, date).

## 9. Verification before you deliver

1. `npm install`, `npm test`, `npm run build` must pass. If your environment cannot run one, say so.
2. Unit tests for all pure logic (calc, rules, parsers, state machines). Include golden-value tests for money math.
3. Integration tests (tenant isolation, guards, module-off 404/403) in `tests/integration/`.
4. Manually walk the main flow in `npm run dev` if you can and list what you clicked.
5. No leftover TODO that breaks the flow. Known gaps go into notes.

## 10. Delivery format

Return **one delta zip** named `diagnostic-saas-phase-<N>-delta.zip` with top folder `diagnostic-saas/`, containing ONLY files you added or changed, at their exact repo paths. Include `docs/phase-notes/PHASE-<N>-NOTES.md` with:

1. Summary (what works, what does not)
2. Files added (list) and files modified (list)
3. **Shared edits**: each edit with exact before/after lines
4. New dependencies and env vars
5. New permissions, events emitted/handled, routes/pages added
6. Contract deviations (should be none) and requests to other phases
7. Exactly what you ran and the results (`npm test` counts, build status, integration tests)
8. Known issues

## 11. Merge order and conflict rules (for the integrator)

Merge 4, 5, 6, 7, 8, 9, 10 in that order on top of the baseline. New files never conflict. Shared-file edits are merged by hand from the notes. After merging: `npm install`, `npm test`, `npm run build`, integration tests, and a full flow check (patient -> serial -> invoice -> payment -> lab -> report -> accounts).
