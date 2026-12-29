# Phase 4 notes: Billing, invoices, invoice template, 2-copy printing

## 0. Read this first (what was NOT verified)

I could not run `npm install` (no registry access in my sandbox), so **`npm run build` was not run and the app was never started in a browser**. Specifically:

- **Not run:** `npm install`, `npm run build`, `npm run dev`, any click-through of the UI.
- **Not run against real MongoDB:** the integration tests (`tests/integration/billing.test.mjs`). `mongoose` is not installed here; the baseline's own two integration files fail the same way in my sandbox. I ran the new file only against a throwaway in-memory fake of mongoose (kept in `/tmp`, **not shipped**). It exercises the real service, `scoped()`, models and event bus, but it is not MongoDB: it cannot prove index behaviour, query casting, or atomicity of `findOneAndUpdate`. Please run `MONGODB_URI_TEST=... npm run test:integration` before merging.
- **Print layouts (A4/A5/80mm/58mm) were not seen in a browser** (no Chrome available). I verified the view-model, the rendered static HTML for 5 fixtures, and the CSS by reading it. Eyeball all four papers once.
- **The QR encoder is self-written and has not been scanned with a real reader.** It is verified structurally (see section 7) and is **default OFF**. Scan a printed QR before enabling it.
- JSX/Next-specific constraints (server/client boundaries, HeroUI prop details) were checked only with esbuild (syntax + import resolution), not by Next's compiler.

## 1. Summary

**Works (as far as the checks in section 7 can show):**

- Pure `calcInvoice` (paisa, `percentOf`, tax after discount) with golden tests; pure discount policy and payment/refund planners.
- Models `Invoice`, `Payment`, `Adjustment`, `PrintLog`; service `createInvoice`, `addPayment`, `cancelInvoice`, `refundPayment` with the contract signatures; invoice numbers `PREFIX-YYYY-000123` via `nextSequence("invoice:<DhakaYear>")`.
- Counter UI, list, detail (due collection, refund, cancel, reprint), reports (doctor-wise discount, daily collection by method, both with CSV), billing settings page, template editor (presets, live preview, version history), print page with Customer/Office copies, DUPLICATE watermark, print log.
- Events `invoice.created`, `payment.received`, `invoice.cancelled`, `payment.refunded` emitted after the DB write succeeds.

**Design decisions you should know about**

1. **No transactions.** Chosen because a standalone `mongod` cannot do them and `scoped()` does not forward a session (I may not change it). Instead: validate everything first; ordered writes (invoice, payments, totals); a **per-invoice short lock** (`opLockToken`/`opLockUntil`, 15 s expiry) so payment/refund/cancel on one invoice serialise; inside the lock `paid`/`due` are **recomputed from the Payment rows**, never trusted from the client or incremented blindly (self-heals after a crash). If invoice creation fails midway, payments are deleted and the invoice is marked **cancelled by "system"** (not deleted) so there is no gap in invoice numbers and no dangling record. Documented in the header of `src/lib/billing/service.js`.
2. **Cancel requires net paid == 0.** If money was collected, staff must **refund first, then cancel** (the UI says so). Reason: cancelling must never silently make money disappear; refunds are explicit, permissioned, audited, and emit `payment.refunded` for Phase 5 to void commission. After a refund the invoice stays `active` with due restored; cancelling then sets `due = 0`.
3. **Discount policy interpretation** (the task text is ambiguous): effective limit = `min(maxDiscountPercent, maxPercentByRole[role] ?? 0)`. Above that limit only roles in `approvalRoles` may proceed, up to 100%, and the creating user is recorded as `approvedBy/approvedByName`. With defaults: receptionist/cashier max 5%; clinic_admin up to 20% silently, 20-100% with approval recorded. Any discount > 0 also needs `billing.discount`. All of this is pure (`policy.js`) and unit-tested, so changing the interpretation is a small edit.
4. **Referrer lookup uses the native `referrers` collection** (read-only, with a mandatory `clinicId` filter) because the `Referrer` model belongs to Phase 5 and is not in the baseline. See "Requests to other phases".
5. **Office-only fields** (cashier, referrer, discount doctor, approver) are rendered only on the Office copy; Customer copy never shows them. The print view-model is a **whitelist**, and a test feeds it an invoice containing commission fields and asserts none reach any copy.
6. `Invoice.date` (Dhaka `YYYY-MM-DD`) is an additive field used for list/report filtering. `Invoice.doctorName` is stored on `visit` items (snapshot) for printing. Neither changes the contract fields.

## 2. Files

**Added (51 source + 10 test + this file):**

- `src/lib/models/Invoice.js`, `Payment.js`, `Adjustment.js`, `PrintLog.js`
- `src/lib/validators/billing.js`
- `src/lib/billing/`: `calc.js`, `policy.js`, `number.js`, `items.js`, `constants.js`, `filters.js`, `reports.js`, `serialize.js`, `template-config.js`, `template-default.js`, `print-model.js`, `sample-invoice.js`, `barcode.js`, `qr.js` (all pure) and `service.js`, `queries.js`, `report-service.js`, `print-service.js`, `settings.js`, `referrer.js`, `route.js` (server)
- `src/app/api/v1/invoices/`: `route.js`, `[id]/route.js`, `[id]/payments`, `[id]/cancel`, `[id]/refund`, `[id]/print-log`, `catalog`, `template`, `reports/doctor-discount`, `reports/daily-collection`
- `src/app/api/v1/settings/billing/route.js`
- `src/app/dashboard/billing/`: `page.jsx`, `new/page.jsx`, `[id]/page.jsx`, `[id]/print/page.jsx`, `reports/page.jsx`
- `src/app/dashboard/settings/billing/page.jsx`, `src/app/dashboard/settings/invoice-template/page.jsx`
- `src/components/billing/`: `InvoiceCounter`, `InvoiceActions`, `InvoicePaper`, `PrintDocument`, `PrintShell`, `BillingSettingsForm`, `TemplateEditor` (.jsx)
- `tests/unit/billing-{calc,policy,misc,template,print,reports,codes,guards,validators}.test.mjs`, `tests/integration/billing.test.mjs`
- `docs/phase-notes/PHASE-4-NOTES.md`

**Modified (4):** `README.md`, `src/lib/nav.config.js`, `src/lib/permissions.js`, `tests/unit/events-nav.test.mjs` (see section 3; the last one is **outside the contract's list of allowed shared edits**).

## 3. Shared edits (exact lines)

**`src/lib/nav.config.js`** (3 lines, only `built` flipped)
```
- { id: "billing", href: "/dashboard/billing", label: "বিলিং", module: "billing", permission: "billing.view", built: false },
+ { id: "billing", href: "/dashboard/billing", label: "বিলিং", module: "billing", permission: "billing.view", built: true },
- { id: "invoice-template", href: "/dashboard/settings/invoice-template", ... permission: "settings.manage", built: false },
+ { id: "invoice-template", href: "/dashboard/settings/invoice-template", ... permission: "settings.manage", built: true },
- { id: "billing", href: "/dashboard/settings/billing", ... permission: "settings.manage", built: false },
+ { id: "billing", href: "/dashboard/settings/billing", ... permission: "settings.manage", built: true },
```
(whitespace/other columns on those lines unchanged)

**`src/lib/permissions.js`** (2 lines appended, nothing removed or renamed)
```
receptionist:  "opd.*", "billing.view", "billing.create", "billing.print",
+                "billing.pay", "billing.discount",
cashier:       "billing.view", "billing.create", "billing.pay", "billing.print", "accounts.cashClose",
+                "billing.discount", "billing.reprint",
```
Rationale: receptionists run the counter, so they must be able to take payment (`billing.pay`, also needed for payment lines at creation) and give role-limited discounts (`billing.discount`). Cashier gets `billing.reprint`. **Refund and cancel stay admin-only; accountant stays read-only; receptionist has no reprint.**

**`README.md`**: appended a "ফেজ ৪" section at the end (9 lines).

**`tests/unit/events-nav.test.mjs` (line 39), not covered by contract section 4:** a baseline test asserted that billing is *not* built:
```
- assert.ok(!items.some((i) => i.id === "billing")); // এখনো built: false
+ assert.ok(items.some((i) => i.id === "billing")); // ফেজ ৪: billing এখন built: true
```
This test fails the moment the contract-mandated `built` flip is made, so I changed that single assertion rather than hand over a red `npm test`. If you prefer, drop my change and update the baseline test yourself; either way the line must change.

No edits to `events/register.js` (no event handlers in this phase), `package.json`, or `.env.example`.

## 4. Dependencies and env vars

None added. No new env vars.

## 5. Permissions, events, routes, pages

- **Permissions used:** `billing.view|create|pay|discount|print|reprint|refund|cancel`, `settings.manage`. All `billing.*` resolve to module `billing` (module off => blocked; unit-tested).
- **Events emitted (payloads per contract section 6):** `invoice.created {ctx, invoice}`, `payment.received {ctx, invoice, payment}`, `invoice.cancelled {ctx, invoice, reason}`, `payment.refunded {ctx, invoice, payment}`. Not emitted on failure. **Note:** payments taken *at creation* each emit their own `payment.received` right after `invoice.created`. Handlers must be idempotent (key on `payment.id`). No events handled.
- **API:** listed in README. Extra routes beyond the contract: `GET /invoices/catalog` (billing.create; active tests/packages for the counter, so billing works even if the `tests` module is off), `GET|POST /invoices/template` (settings.manage), `/invoices/reports/*` (billing.view), `GET|PATCH /settings/billing` (settings.manage).
- **Guard order:** session -> clinic match -> module -> permission. `clinicRoute` already does module-then-permission for `billing.*`. Settings routes/pages (`settings.manage` has no module) go through `billingGuardedRoute` / an explicit `notFound()` for billing-off.
- **Reports permission:** `billing.view` (contract has no separate reports permission), so receptionists can see the discount-by-doctor report. Say so if you want it tighter.

## 6. Contract deviations and requests to other phases

**Deviations (additive only, no field or signature removed):**

- `createInvoice` accepts an optional `idempotencyKey` (stored on the invoice, unique per clinic) so a double-click or network retry cannot create two invoices. `addPayment` accepts `idempotencyKey` (required by the task). Neither changes behaviour when omitted.
- Extra optional fields noted in section 1 (`Invoice.date`, `items[].doctorName`, lock fields `opLockToken/opLockUntil/idempotencyKey`, all stripped from serialized output).
- The service itself enforces `billing.discount` and the role limit (not only the route), so Phase 8 calling `createInvoice` directly with a `nurse` ctx and a discount is rejected; with 0% discount it is unaffected. The service does **not** require `billing.pay` for `payments[]` (the HTTP route does), so inpatient advances via the service are fine.
- The uploaded `BUILD-CONTRACT.md` differs slightly from `docs/BUILD-CONTRACT.md` in the repo (the repo copy adds `SETTINGS_LINKS` wording). I followed the repo copy. `docs/PLAN.md` was not in the zip, so I could not read it.

**Requests to other phases:**

- **Phase 5 (Referral):** `src/lib/billing/referrer.js` reads the `referrers` collection natively (read-only, `clinicId` filter) and expects `{ name, type, active }`. Once your `Referrer` model exists, replace that body with `scoped(Referrer, clinicId).findById(id)`. `GET /api/v1/referrers?active=1` must return `{ ok, referrers:[{ id, name, type }] }` (the counter hides the picker on any non-OK response). Invoices store `referrer { referrerId, name, type }`; commission data is never stored on or printed from invoices. Listen to `payment.refunded` / `invoice.cancelled` to reverse commission.
- **Phase 6 (Lab):** use `invoice.created` and read `invoice.items[].tests[]` (package already expanded, `testId` is a string in events). Items are immutable.
- **Phase 8 (Inpatient):** call `createInvoice` with `service` items (`name`, `unitPrice`, `qty`); set `appointmentId` only for OPD.

## 7. What I actually ran, and results

| Check | Result |
|---|---|
| `npm install` | **Not run** (no network) |
| `npm run build` | **Not run** |
| `npm test` (unit) | **182 pass, 0 fail** (baseline 90 + 92 new). `zod`/`react` were resolved from a pre-installed tools directory via a temporary `node_modules` symlink (removed before packaging); no `mongoose`/`next`/`@heroui` involved in unit tests |
| Integration, real MongoDB | **Not run** |
| Integration, in-memory fake | `tests/integration/billing.test.mjs` **21 pass, 0 fail** (fake only; see section 0) |
| Mutation check on the fake | With the per-invoice lock disabled, the parallel-payment and idempotency tests **fail** (2 failures); restored, all pass. So those tests do detect lost-update races, at least under the fake |
| Syntax | `node --check` on all new `.js`; esbuild parse on all new `.jsx` |
| Import/export resolution | esbuild bundle (packages external, `@` aliased) of all 25 new route/page/component entry files (their lib imports are followed): no unresolved imports or missing exports. A negative control confirmed the check fails on a bad import |
| Print render | 5 fixtures (A4 classic, A5 compact, 80mm thermal, 58mm thermal + QR, A4 modern) rendered to static HTML with `react-dom/server` with no error; fixture commission amount absent from output. **No visual check** (no browser) |
| QR | RS ECC matches the ISO example vector (`168 72 22 82 217 54 156 0 46 15 180 122 16`); format bits = `0x77C4`; unit test decodes the matrix back through an independent reader (format x2, codewords, text) for 5 inputs. **Not scanned** |
| Code 128 | Pattern table consistent (107 distinct, width sums 11/13), checksum tested. **Not scanned** |

What the tests cover: golden money values computed independently with BigInt (0%, 100%, odd paisa, half-up cases, tax-after-discount, 37-item invoice); discount policy; overpayment (sequential and 8-way parallel); idempotency; locked items; sequential unique numbering under 25 parallel creates; tenant isolation (service, queries, reports); module-off blocking; events after DB write; print-log permission and parallel first-print; both compensation paths (failure while writing payments, failure while updating totals); reports; list filters.

## 8. Known issues and gaps

- Everything in section 0.
- **Print CSS relies on one override** of the dashboard layout padding: `div.mx-auto.max-w-6xl { max-width:none; padding:0 }` inside `@media print` (in `PrintDocument.jsx`), so thermal widths are not eaten by layout padding. If the dashboard layout's wrapper classes change, thermal prints will get margins again.
- "Two copies on one page" uses `break-inside: avoid` per copy: if both do not fit one sheet (long item list, A5), the second copy flows to the next page rather than being clipped. Thermal always prints copies one after another.
- A burned invoice number is possible in two rare cases: two simultaneous submits with the same `idempotencyKey` (loser's number is skipped), and a process crash between number allocation and insert. A failure *after* insert never leaves a gap (the invoice is system-cancelled).
- A crash while holding the lock blocks that one invoice for up to 15 s (then auto-expires). A crash between inserting a payment and updating totals leaves `paid` stale until the next payment/refund/cancel on that invoice, or `reconcileInvoice`. The detail page shows a warning if `paid` differs from the sum of payments. `reconcileInvoice(ctx, id)` is exported (no UI button).
- Clinic settings are read from the 60-second tenant cache for `invoicePrefix`/`taxPercent`, so a prefix change can lag by up to a minute.
- Refund method is not restricted to the method originally used; the total is only capped at net paid.
- Daily collection includes payments and refunds on cancelled invoices (cash actually moved); the discount report excludes cancelled invoices. Average % is a simple mean of invoice discount percentages (labelled in the UI).
- Template editor "live preview" is scaled by real millimetres inside a scrolling box; on narrow screens it scrolls horizontally.
- No UI button for `reconcileInvoice`; no PDF export; no per-method refund limits; no edit of an invoice after creation by design.
