# PHASE 7 NOTES: SMS, analytics, audit viewer

## 1. Summary
**Written and unit-tested:** SMS provider interface (`console`, BulkSMSBD, Greenweb adapters), `countSmsSegments`, template renderer, per-clinic credit ledger with atomic deduction/refund, event handlers (`appointment.created`, `lab.report_approved`), manual due-reminder, templates editor + settings, send-log page with filters/failure reasons, super-admin top-up page, analytics dashboard (today cards, daily income, payment methods, top tests, doctor-wise, new vs returning, CSV), audit viewer (filters, diff, pagination).
**Not verified in my environment** (see section 7): `npm install`, `npm run build`, integration tests, any browser run, live gateway calls.

Design decisions
- Credit balance source of truth = existing `Clinic.limits.smsCredits`, changed only by single atomic `findOneAndUpdate` (`$gte` guard + `$inc`), so parallel sends cannot go negative. `SmsCreditLedger` records every change (`send`, `refund`, `topup`).
- Send order: validate phone/text -> create `SmsLog(queued)` (unique partial index on `clinicId+dedupeKey` makes event retries idempotent) -> deduct -> provider -> mark sent, or refund + mark failed with reason.
- Charts are plain server-rendered SVG. `recharts` was allowed but not added (no dependency change).
- Phase 4 models are not in the baseline. Analytics reads `invoices` / `payments` collections through read-only `strict:false` view models (`src/lib/analytics/sources.js`) using contract section 5.2 field names. Nothing writes through them.
- API key field is stored as `moduleSettings.sms.secret` because `audit-sanitize.js` drops keys named `secret`; it is never returned by the API (only `hasSecret`).

Metric definitions (so the numbers are not misread)
- Today's patients: distinct patients with a non-cancelled appointment today or a non-cancelled invoice created today.
- Collection: net of payments minus refunds by `Payment.date`. Due: "today" = due on invoices created today; "total" = due on all active invoices.
- Doctor-wise: from appointments (cancelled excluded); income = visit `fee` of `arrived`/`seen` appointments only.
- Top tests: counts from `invoice.items[].tests[]` (packages expanded); revenue only for directly-sold `test` items.
- New vs returning: visit on the patient's registration day = new, later = returning.

## 2. Files
Added:
- Models: `src/lib/models/SmsLog.js`, `SmsCreditLedger.js`
- `src/lib/sms/`: `segments.js render.js settings.js settings-service.js events-build.js handlers.js service.js credits.js query.js format.js providers/{index,console,bulksmsbd,greenweb,http}.js`
- `src/lib/analytics/`: `bucket.js reports.js service.js sources.js`
- `src/lib/audit-viewer/`: `diff.js query.js service.js`
- `src/lib/validators/sms.js`
- Pages: `src/app/dashboard/{sms/page.jsx, sms/due-reminder/page.jsx, settings/sms/page.jsx, analytics/page.jsx, audit/page.jsx}`, `src/app/super-admin/sms-credits/page.jsx`
- APIs: `src/app/api/v1/sms/route.js`, `sms/due-reminder/route.js`, `settings/sms/route.js`, `analytics/route.js`, `analytics/export/route.js`, `audit/route.js`, `src/app/api/super-admin/sms-credits/route.js`
- Components: `src/components/sms/{DueReminderButton,SmsSettingsForm,TopUpForm}.jsx`, `src/components/analytics/Charts.jsx`
- Tests (unit): `sms-segments, sms-render, sms-providers, sms-validators, sms-nav-handlers, analytics-bucket, audit-viewer` (`tests/unit/*.test.mjs`); (integration): `sms-credits-isolation, analytics-audit`
- `docs/phase-notes/PHASE-7-NOTES.md`

Modified (shared, see 3): `src/lib/nav.config.js`, `src/lib/events/register.js`, `src/lib/permissions.js`, `.env.example`, `README.md`

## 3. Shared edits
`src/lib/nav.config.js` (only `built` flags):
- `id:"sms"` `built: false` -> `built: true`
- `id:"analytics"` `built: false` -> `built: true`
- `id:"audit"` `built: false` -> `built: true`
- SETTINGS_LINKS `id:"sms"` (`/dashboard/settings/sms`) `built: false` -> `built: true`

`src/lib/events/register.js`: appended `import "../sms/handlers.js";` after `export {};`

`src/lib/permissions.js` (append only):
- receptionist: `"billing.print",` -> `"billing.print", "sms.view",`
- accountant: `"analytics.view"]` -> `"analytics.view", "sms.view"]`

`.env.example`, `README.md`: appended sections.

## 4. Dependencies / env
No new dependencies. Optional env: `SMS_API_KEY`, `SMS_BULKSMSBD_API_KEY`, `SMS_GREENWEB_API_KEY`, `SMS_SENDER_ID`.

## 5. Permissions, events, routes
- Permissions used: `sms.view` (log, receptionist + accountant + admin), `sms.manage` (settings, due reminder; admin only), `analytics.view` (existing for accountant), `staff.manage` (audit; admin only).
- Handles: `appointment.created`, `lab.report_approved` (once per lab order; corrections do not re-send). Emits nothing.
- Pages: `/dashboard/sms`, `/dashboard/sms/due-reminder`, `/dashboard/settings/sms`, `/dashboard/analytics`, `/dashboard/audit`, `/super-admin/sms-credits`.
- APIs: `GET /api/v1/sms`, `POST /api/v1/sms/due-reminder`, `GET|PATCH /api/v1/settings/sms`, `GET /api/v1/analytics`, `GET /api/v1/analytics/export`, `GET /api/v1/audit`, `GET|POST /api/super-admin/sms-credits`.
- Audit actions written: `sms.due_reminder`, `sms.topup`, `settings.update` (via saveModuleSettings).

## 6. Contract deviations and requests
- Deviation (minor): the `SmsCreditLedger` balance lives in `Clinic.limits.smsCredits` (existing baseline field) rather than a separate balance doc.
- Deviation (minor): the audit viewer helper folder is `src/lib/audit-viewer/` (the contract only names `sms` and `analytics` for me); it is new files only.
- **Request to integrator / Phase 9:** add a link to `/super-admin/sms-credits` in `src/app/super-admin/layout.jsx` (not an allowed shared edit for me). Until then the page is reachable by URL only.
- **Request to Phase 4:** on the billing list, link to `/dashboard/sms/due-reminder?invoiceId=<id>` for invoices with due > 0 (page already built). Confirm Mongoose model names are `Invoice` and `Payment` (collections `invoices`, `payments`); otherwise change the two names in `src/lib/analytics/sources.js`.
- **Warning (baseline behavior):** `PATCH /api/super-admin/clinics/[id]` with a changed `plan` resets `limits` via `limitsForPlan`, which overwrites `limits.smsCredits`. A plan change will wipe a clinic's SMS balance. Phase 9 or the integrator should preserve `smsCredits` there.
- `docs/PLAN.md` mentioned in the contract is not in the baseline zip; I worked from the contract and CLAUDE.md only.

## 7. What I ran
Run:
- `node tests/run-unit.mjs` (what `npm test` executes): **149 tests, 149 pass, 0 fail**, including the baseline suites. In this sandbox only `zod` was available (symlinked temporarily for the validator tests; not shipped).
- esbuild syntax parse of all 37 new/changed JS/JSX files under `src`: no errors. This is a parse check only, not a build.
- `node --check` on both integration test files.

NOT run (could not in this environment: no MongoDB, no network, no `next`/`mongoose`/`@heroui` packages):
- `npm install`, `npm run build`
- `npm run test:integration` (`tests/integration/sms-credits-isolation.test.mjs`, `analytics-audit.test.mjs`). They are written but have never executed, so expect to fix small issues on first run.
- Any `npm run dev` walk-through; no page has been rendered in a browser.
- Live BulkSMSBD/Greenweb calls. Endpoints, field names and response formats in those adapters are from documentation as I understood it and need a real test before production.
- Route-level module-off 403/404 and permission checks need Next request context; they rely on `clinicRoute`/`requireClinicPage` (unchanged baseline guards). I tested module-off at handler level and nav level only.

Integration tests cover: tenant isolation (logs, ledger, credits, analytics, audit), 25 parallel sends on 5 credits (exactly 5 sent, balance 0, ledger sum -5), multi-segment parallel spend, refund on provider failure/exception, dedupe, top-up, module-off handler, template-off, secret not in audit log, Dhaka midnight boundary, net income with refunds, doctor/new-vs-returning, audit filters and pagination.

## 8. Known issues
- Handlers await the gateway (8 s timeout) inside the request that emitted the event, so a slow gateway can delay serial booking by up to 8 s. A queue/background worker would fix it; not in scope.
- A crash between credit deduction and provider call leaves a `queued` log with credits charged; no reaper exists.
- `ledger` has no opening-balance entry for plan-granted credits, so ledger sum equals balance only for credits added after the module starts being used.
- Doctor income uses appointment visit fees, not invoices (works without billing, but will differ from invoice totals).
- Audit facets use `distinct` over the whole clinic log; fine for now, slow on very large logs.
- Analytics caps new-vs-returning at 50,000 distinct (day, patient) pairs per query.
- Unknown gateways' unicode handling (Bangla) is unverified.
