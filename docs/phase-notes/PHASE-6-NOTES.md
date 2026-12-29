# PHASE 6 NOTES: Lab workflow and reports

## 1. Summary
Built per BUILD-CONTRACT 5.4 and the Phase 6 prompt.

Works (by design, see "What was run" for what is actually verified):
- Parameter templates per test (`TestTemplate`), pure range/flag engine (`src/lib/lab/ranges.js`) incl. age-in-months/days handling, gender/age specific ranges, critical values, plausibility warnings, qualified values (`<0.5`).
- `invoice.created` handler creates one `LabOrder` per test in `invoice.items[].tests` (dedup by testId, idempotent on `invoiceId+testId`, only if `clinic.modules.lab`, never throws). Manual orders (no invoice) behind setting `allowManualOrders`.
- Worklist, sample collection, Code 39 barcode label printing, result entry (draft/submit), approval creating immutable `LabReportVersion`, separate-approver rule, reopen-with-reason => new version, delivery log, report print (per order and per invoice), verify-code lookup (staff only), report template editor (DocTemplate type `labReport`, versioned, live preview, signatories per test code), settings page.
- Pure state machine `src/lib/lab/status.js`.
- Emits `lab.report_approved`. All state-changing actions call `writeAudit`.

Not done / deviations (see section 8): no QR code (needs a QR encoder dependency), no PDF file generation (browser print only).

## 2. Files
Added:
- `src/lib/lab/{ranges,status,barcode,verify,signatories,template-validate,sample,settings,report-template,invoice-access,service,handlers}.js`
- `src/lib/models/{TestTemplate,LabOrder,LabReportVersion}.js`, `src/lib/validators/lab.js`
- `src/app/api/v1/lab/**` (orders, orders/[id], orders/[id]/action, templates, templates/[testId], rebuild, verify, report-template), `src/app/api/v1/settings/lab/route.js`
- `src/app/dashboard/lab/**` (layout, worklist, new, orders/[id], label, report, invoice/[invoiceId]/report, templates, templates/[testId], verify), `src/app/dashboard/settings/lab/page.jsx`, `src/app/dashboard/settings/report-template/page.jsx`
- `src/components/lab/*`
- `tests/unit/lab-ranges.test.mjs`, `tests/unit/lab-misc.test.mjs`, `tests/integration/lab-flow.test.mjs`
- `docs/phase-notes/PHASE-6-NOTES.md`

Modified (shared files): see section 3. Also `README.md` (appended a Phase 6 section at the end).

## 3. Shared edits (exact)
1. `src/lib/nav.config.js`: three `built: false` -> `built: true`
   - NAV_ITEMS `id: "lab"`
   - SETTINGS_LINKS `id: "lab"` and `id: "report-template"`
2. `src/lib/events/register.js`: appended `import "../lab/handlers.js";`
3. `src/lib/permissions.js` (append-only grants):
   - receptionist: `+ "lab.view", "lab.print"`
   - cashier: `+ "lab.view", "lab.print"`
   - doctor: `+ "lab.print"`
4. `tests/unit/events-nav.test.mjs`: the two event-bus tests now call `resetWithoutRegistered()` (resets and sets `globalThis.__eventsRegistered = true`) so unit tests do not load the real handler modules, which import mongoose. **Every later phase that appends to `register.js` needs this same treatment; the integrator should keep this edit once.**

## 4. Dependencies and env vars
None added. No new env vars.

## 5. Permissions, events, routes
- Permissions used: `lab.view`, `lab.entry` (collect/process/save/submit, manual orders), `lab.approve` (approve, reopen, edit test templates, rebuild), `lab.print` (deliver), `settings.manage` (report template, lab settings). `doctor` gets `lab.print` (see section 3).
- Emits: `lab.report_approved { ctx, labOrder, version }`.
- Handles: `invoice.created`.
- Pages: `/dashboard/lab`, `/dashboard/lab/new`, `/dashboard/lab/orders/[id]`, `.../label`, `.../report`, `/dashboard/lab/invoice/[invoiceId]/report`, `/dashboard/lab/templates`, `/dashboard/lab/templates/[testId]`, `/dashboard/lab/verify`, `/dashboard/settings/lab`, `/dashboard/settings/report-template`.
- APIs under `/api/v1/lab/*` and `/api/v1/settings/lab`.
- Settings key `lab`: `{ requireSeparateApprover:true, blockReportIfDue:false, allowManualOrders:true }`.
- `LabOrder.sampleBarcode` format `S26-000123` (counter key `sample:<year>`), Code 39 compatible.

## 6. Contract notes
- `LabOrder` has extra optional fields beyond 5.4: `manual`, `sampleCollected*`, `reopen*`, `deliveries[]`, `resultNote`. `invoiceId` is absent for manual orders (unique index on `clinicId+invoiceId+testId` is partial: only when `invoiceId` is an ObjectId).
- Reading invoices (due amount, rebuild): the Invoice model is Phase 4's. `src/lib/lab/invoice-access.js` is the single seam; it reads the native `invoices` collection (tenant filter written by hand), read-only. If Phase 4's collection name or `due`/`items[].tests` shape differs, only this file and `createOrdersFromInvoice` change.
- `blockReportIfDue` is implemented as a red warning + required confirmation checkbox, not a hard block.
- Order does not react to `invoice.cancelled` (not in contract for this phase). **Request to integrator:** decide whether cancelling an invoice should block/void its lab orders (suggest: add a handler in a later pass).

## 7. Requests to other phases
- Phase 4: emit `invoice.created` with `ctx.clinic.modules` and `invoice.items[].tests[{testId,code,name}]`, `invoice.patientId`, `invoice.patient`, `invoice.id`, `invoice.invoiceNo`. Collection name must be `invoices` with `clinicId` as ObjectId (default for model `Invoice`).
- Phase 4 could link to `/dashboard/lab/invoice/<invoiceId>/report` from its invoice detail page.

## 8. What was run
- `npm test` (unit): 112 tests, all pass in the authoring sandbox (Node 22). New: 22 tests for ranges/flags (golden values, boundaries, age units), state machine, Code 39 table structure, verify codes, signatories, template validation.
- Static checks by script: syntax (`node --check` on all .js/.mjs), bracket/backtick balance on all .jsx, every import path resolves, route files export only HTTP handlers, no client component imports a server-only module, pure lab libs have only relative imports.
- **NOT run** (sandbox has no network, so no `npm install`): `npm install`, `npm run build`, the dev server, integration tests (`tests/integration/lab-flow.test.mjs` needs `MONGODB_URI_TEST`), and any browser/printer/barcode-scanner test. JSX files were not compiled.

## 9. Known issues
- Code 39 pattern table is verified structurally (44 unique patterns, 3 wide elements each) but not with a real scanner. Test-scan a printed label.
- No QR code on reports (verify code printed as text; staff verify page exists).
- No PDF generation, browser print only.
- Report templates: per-test signatory matching is by test code list in the signatory (empty = all tests).
- Corrections: while a correction is open the latest approved version stays the printable report and is marked "সংশোধন চলছে".
