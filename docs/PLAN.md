# Diagnostic SaaS — Final Plan (Product Spec)

> **Integrator note:** This document is the product master plan (`Diagnostic SaaS — Final Plan`). For parallel phase implementation details, data schemas, and current scope decisions (e.g. management-system-only scope without public site / `patientPortal` for Phases 1–7), `docs/BUILD-CONTRACT.md` is the authoritative engineering contract.

## ১. চূড়ান্ত সিদ্ধান্তসমূহ (Final Decisions)

- **আর্কিটেকচার:** একটা কোডবেস + একটা ডাটাবেস, multi-tenant (প্রতি ক্লিনিকের জন্য আলাদা কোড কপি নয়)
- **ভাষা:** JavaScript (JSX), Next.js App Router
- **UI:** HeroUI + Tailwind (Gravity UI ঐচ্ছিক)
- **Auth:** Better Auth (organization/role সাপোর্টসহ)
- **ডাটাবেস:** MongoDB (Mongoose), প্রতিটা ডকুমেন্টে `clinicId`
- **ফাইল:** Cloudinary বা S3-সামঞ্জস্যপূর্ণ স্টোরেজ (রিপোর্ট PDF, লোগো)
- **টাকার হিসাব:** সব টাকা পূর্ণসংখ্যায় (পয়সা) সংরক্ষণ; দেখানোর সময় ৳ ফরম্যাট
- **ফিচার নিয়ন্ত্রণ:** Feature flags: ক্লিনিক অনুযায়ী মডিউল অন/অফ
- **কাস্টম ফিচার:** কোড ফর্ক নয়; নতুন মডিউল বানিয়ে flag দিয়ে নিয়ন্ত্রণ
- **সাবস্ক্রিপশন:** ম্যানুয়াল শুরু (মেয়াদ তারিখ + পেমেন্ট রেকর্ড), পরে গেটওয়ে
- **হোস্টিং:** VPS (Docker + Caddy) অথবা Vercel Pro

## ২. ডোমেইন ও হোস্টিং

- **সাবডোমেইন (ডিফল্ট):** `fahim.yourapp.com`
- **কাস্টম ডোমেইন:** `fahimdiagnostic.com` (Premium)
- **On-Demand TLS ask endpoint (Phase 9/10):** `GET /api/internal/domain-check?domain=xxx` — ডাটাবেসে থাকলে `200`, নইলে `404`।

## ৩. মডিউল সিস্টেম ও প্ল্যান প্রিসেট

- **Dependencies:** `referral -> billing`, `lab -> billing, tests`, `accounts -> billing`, `inpatient -> billing`, `delivery -> inpatient`, `ot -> inpatient`
- **Plans:**
  - **Basic:** `opd`, `tests`, `billing`
  - **Standard:** Basic + `referral`, `lab`, `accounts`, `sms`
  - **Premium:** Standard + `analytics`, custom domain (Note: `patientPortal` deferred per `BUILD-CONTRACT.md` §1)
  - **Hospital Add-on:** `inpatient`, `delivery`, `ot`
  - **Custom:** সুপার-অ্যাডমিন যা বেছে দেবে

## ৪–৫. Tenant আইসোলেশন ও রোল/পারমিশন

- সব ডাটাবেস কোয়েরি `src/lib/db/scoped.js` দিয়ে (`clinicId` বাধ্যতামূলক, প্রতিটা ইনডেক্স `{ clinicId: 1, ... }`)।
- API গার্ড ক্রম: session → `clinicId` match → `requireModule` → `requirePermission`।
- রোল: `super_admin`, `clinic_admin`, `receptionist`, `cashier`, `lab_tech`, `doctor`, `accountant`, `nurse`।

## ৬–৭. মডিউল ও ডেটা কালেকশন

- **Core:** `clinics`, `users`, `doctors`, `patients`, `auditLogs`, `docTemplates`
- **OPD:** `appointments` (serial auto-numbering, slip print)
- **Tests:** `tests`, `testPackages`, `masterTests` (CSV import/export)
- **Billing:** `invoices` (locked after create, percent discount attributed to `discountDoctorId`, 2-copy print Customer + Office, template editor + versioning), `payments` (idempotency key), `adjustments`, `printLogs`
- **Referral & Accounts:** `referrers`, `commissions`, `commissionPayouts`, `expenses`, `cashClosings`, `reconciliations`
- **Lab:** `testTemplates`, `labOrders`, `labReportVersions` (immutable approved versions, separate approver, Code 39 sample barcode, QR verification code, report template editor)
- **SMS & Analytics:** `smsLogs`, `smsCreditLedgers`, analytics dashboard + CSV export, audit log viewer
- **Future (Phases 8–10):** `wards`, `beds`, `admissions`, `deliveryRecords`, `otBookings`, `subscriptionPayments`, `GET /api/internal/domain-check`, Docker + Caddy + backup deploy

## ৯.১ রিপোর্ট ও হিসাবের নির্ভুলতা (Accuracy Rules)

- **ল্যাব:** ডাবল-চেক (এন্ট্রি ≠ অনুমোদন), রোগী ও নমুনা বারকোড মিল, টেমপ্লেটে স্থির রেফারেন্স রেঞ্জ, ইনপুট ভ্যালিডেশন ও H/L/Critical ফ্ল্যাগ, অপরিবর্তনীয় `LabReportVersion`, QR ভেরিফিকেশন কোড, ডেলিভারি লগ, কোনো চিকিৎসা-সিদ্ধান্ত নয়।
- **হিসাব:** কেন্দ্রীয় ফাংশনে (`money.js`, `billing/calc.js`) পূর্ণসংখ্যা পয়সা ও একক half-up রাউন্ডিং, দৈনিক রিকনসিলিয়েশন (ইনভয়েস ব্যালেন্স, কমিশন, ক্যাশ ক্লোজিং, ডাক্তার-ডিসকাউন্ট, পেআউট), `Asia/Dhaka` টাইমজোন, ইনভয়েস ও কমিশনের স্ন্যাপশট, অডিট লগ।
