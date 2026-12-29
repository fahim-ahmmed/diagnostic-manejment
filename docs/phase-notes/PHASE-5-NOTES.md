# PHASE 5 NOTES — রেফারেল কমিশন ও হিসাব (Referral commissions & Accounts)

## 1. Summary

**কাজ করে (ইউনিট টেস্টে প্রমাণিত, বাস্তব DB ছাড়া):** কমিশন ইঞ্জিন (pure, `percentOf`, largest-remainder ডিসকাউন্ট বণ্টন), ইভেন্টের জীবনচক্র-পরিকল্পনা (তৈরি/বাতিল/রিফান্ড), পেআউট পরিকল্পনা, স্টেটমেন্ট, ডাক্তার-ডিসকাউন্ট গ্রুপিং, আয়-ব্যয়/লাভ-ক্ষতি/বকেয়া/প্রাপ্য রিপোর্ট ও CSV, ক্যাশ ক্লোজিং হিসাব, পাঁচটা রিকনসিলিয়েশন চেক, ঢাকার দিনের সীমা, জোড বৈধতা (zod) — সবই `tests/unit/` এ।

**লেখা আছে কিন্তু চালিয়ে দেখা হয়নি:** সব DB-নির্ভর সার্ভিস (`service.js`, `handlers.js`, `reconciliation-service.js`, `invoice-access.js`), ১৫টা API রুট, সব পেজ/কম্পোনেন্ট, সার্ভার অ্যাকশন, এবং ইন্টিগ্রেশন টেস্ট। কারণ: এই পরিবেশে নেটওয়ার্ক, MongoDB, `mongoose` ও Next.js ছিল না (বিস্তারিত §7)। `next build` চালানো হয়নি।

**কী করে:** রেফারার CRUD + রুল এডিটর + সক্রিয়/নিষ্ক্রিয়; `GET /api/v1/referrers?active=1` চুক্তি 5.3 এর আকারে; `invoice.created` → কমিশন (ইনভয়েস প্রতি একটাই, unique index); `invoice.cancelled`/`payment.refunded` → void/সমন্বয়/clawback; কমিশন তালিকা + মাসের সারাংশ + ফিল্টার; পেআউট (প্রতিটা কমিশন ঠিক একবার paid); ছাপার যোগ্য স্টেটমেন্ট; ডাক্তার-ভিত্তিক ডিসকাউন্ট (যোগফল মেলানো); খরচ CRUD (সম্পাদনযোগ্য ক্যাটাগরি); ক্যাশ ক্লোজিং (লক/রিওপেন-কারণসহ); রিপোর্ট + CSV; রিকনসিলিয়েশন (সার্ভার অ্যাকশন + পেজ + cron-ready এন্ডপয়েন্ট; অমিলে লাল সতর্কতা ও আবশ্যক কারণ); `/dashboard/settings/commission`; সব লেখায় `writeAudit`।

**মূল সিদ্ধান্ত (চুক্তি নীরব ছিল):**
- রুল অগ্রাধিকার: টেস্ট flat → টেস্ট % → ক্যাটাগরি % → ডিফল্ট %; স্পষ্ট ০% ডিফল্টে পড়ে না; flat ডিসকাউন্টে বদলায় না, qty দিয়ে গুণ হয়। প্যাকেজ/ভিজিট/সার্ভিস আইটেমের ক্যাটাগরি "প্যাকেজ"/"ভিজিট"/"সার্ভিস" (ডিফল্ট % ভিজিট ফিতেও খাটে; না চাইলে "ভিজিট" = ০%)।
- ডিসকাউন্ট-ডাক্তার = রেফারার হলে ডাক্তার-অংশ ওই কমিশন থেকে কাটা (`discountDeduction`)। ভিন্ন হলে রেফারারের কমিশন অক্ষত; অংশটা কমিশনে `recoveries[kind=discount_doctor]` (pending) হয়ে থাকে এবং ওই ডাক্তারের (`Referrer.doctorId` লিঙ্কড) পরের পেআউটে নেট হয়। দুজনের তথ্যই কমিশনে রাখা (`discountDoctorId/Name/Share`)। ডাক্তার রেফারার তালিকায় না থাকলে কর্তন শুধু রিপোর্টে দেখা যায়।
- `commissionOn=net` + `discountBorneBy≠clinic` একসাথে হলে ডিসকাউন্টের প্রভাব দুবার পড়ে (বেস কমে + অংশ কাটে); চুক্তির আক্ষরিক অর্থ অনুযায়ী করা, সেটিংস পেজে সতর্কতা আছে।
- কর্তন > কমিশন হলে `amount` ঋণাত্মক থাকে; পেআউটে নেট হয়, নেট > ০ না হলে পেআউট নয়।
- paid কমিশনের ইনভয়েস বাতিল/রিফান্ড → কমিশন paid ই থাকে, ফেরতযোগ্য অঙ্ক `clawback` recovery হয়ে পরের পেআউটে কাটে।
- আয় নগদ-ভিত্তিক (পেমেন্ট − রিফান্ড); কমিশন খরচ পেআউটের দিনে; বকেয়া কমিশন আলাদা "রেফারার প্রাপ্য" রিপোর্টে।
- ক্যাশ ক্লোজিং: expected = নগদ পেমেন্ট − নগদ রিফান্ড, কাউন্টার = `counterId || receivedBy || "main"`; পার্থক্যে নোট আবশ্যক; ক্লোজ হলে ওই তারিখের **খরচ** লক (পেমেন্ট নয় — বিলিংয়ের এলাকা); রিওপেন = `accounts.manage` + কারণ ≥ ৫ অক্ষর; শুধু-`cashClose` ইউজার কেবল নিজের নেওয়া টাকার কাউন্টার ক্লোজ করতে পারে।
- রিকনসিলিয়েশন (`docs/PLAN.md` পড়া যায়নি, §6 দেখুন) পাঁচ চেক: ইনভয়েস ব্যালেন্স, কমিশন-বনাম-ইনভয়েস, ক্যাশ ক্লোজিং, ডাক্তার-ডিসকাউন্ট, পেআউট-অখণ্ডতা। দিন প্রতি একটা রেকর্ড (`ok|mismatch|resolved`)।

## 2. Files added / modified

### Added
- `src/app/api/v1/cash-closings/[id]/reopen/route.js`
- `src/app/api/v1/cash-closings/route.js`
- `src/app/api/v1/commissions/payouts/route.js`
- `src/app/api/v1/commissions/route.js`
- `src/app/api/v1/commissions/statement/route.js`
- `src/app/api/v1/expenses/[id]/route.js`
- `src/app/api/v1/expenses/route.js`
- `src/app/api/v1/reconciliation/[id]/route.js`
- `src/app/api/v1/reconciliation/route.js`
- `src/app/api/v1/reconciliation/run/route.js`
- `src/app/api/v1/referrers/[id]/route.js`
- `src/app/api/v1/referrers/route.js`
- `src/app/api/v1/reports/[type]/route.js`
- `src/app/api/v1/settings/accounts/route.js`
- `src/app/api/v1/settings/commission/route.js`
- `src/app/dashboard/accounts/cash-closing/page.jsx`
- `src/app/dashboard/accounts/expenses/page.jsx`
- `src/app/dashboard/accounts/page.jsx`
- `src/app/dashboard/accounts/reconciliation/actions.js`
- `src/app/dashboard/accounts/reconciliation/page.jsx`
- `src/app/dashboard/accounts/reports/page.jsx`
- `src/app/dashboard/referral/doctor-discounts/page.jsx`
- `src/app/dashboard/referral/page.jsx`
- `src/app/dashboard/referral/payout/page.jsx`
- `src/app/dashboard/referral/payouts/page.jsx`
- `src/app/dashboard/referral/referrers/[id]/page.jsx`
- `src/app/dashboard/referral/referrers/new/page.jsx`
- `src/app/dashboard/referral/referrers/page.jsx`
- `src/app/dashboard/referral/statement/page.jsx`
- `src/app/dashboard/settings/commission/page.jsx`
- `src/components/accounts/CashClosingPanel.jsx`
- `src/components/accounts/ExpenseManager.jsx`
- `src/components/accounts/RowActions.jsx`
- `src/components/accounts/SubNav.jsx`
- `src/components/referral/CommissionSettingsForm.jsx`
- `src/components/referral/PayoutForm.jsx`
- `src/components/referral/ReferrerForm.jsx`
- `src/components/referral/SubNav.jsx`
- `src/lib/accounts/cash.js`
- `src/lib/accounts/categories.js`
- `src/lib/accounts/dates.js`
- `src/lib/accounts/invoice-access.js`
- `src/lib/accounts/reconcile.js`
- `src/lib/accounts/reconciliation-service.js`
- `src/lib/accounts/reports.js`
- `src/lib/accounts/service.js`
- `src/lib/models/CashClosing.js`
- `src/lib/models/Commission.js`
- `src/lib/models/CommissionPayout.js`
- `src/lib/models/Expense.js`
- `src/lib/models/Reconciliation.js`
- `src/lib/models/Referrer.js`
- `src/lib/referral/allocate.js`
- `src/lib/referral/commission.js`
- `src/lib/referral/doctor-discounts.js`
- `src/lib/referral/form-data.js`
- `src/lib/referral/handlers.js`
- `src/lib/referral/lifecycle.js`
- `src/lib/referral/payout.js`
- `src/lib/referral/service.js`
- `src/lib/referral/statement.js`
- `src/lib/validators/accounts.js`
- `src/lib/validators/referral.js`
- `tests/fixtures/referral-billing-fixtures.mjs`
- `tests/integration/accounts-integration.test.mjs`
- `tests/integration/referral-integration.test.mjs`
- `tests/unit/accounts-cash.test.mjs`
- `tests/unit/accounts-dates.test.mjs`
- `tests/unit/accounts-reconcile.test.mjs`
- `tests/unit/accounts-reports.test.mjs`
- `tests/unit/referral-allocate.test.mjs`
- `tests/unit/referral-commission.test.mjs`
- `tests/unit/referral-lifecycle.test.mjs`
- `tests/unit/referral-payout.test.mjs`
- `tests/unit/referral-permissions.test.mjs`

### Modified (শুধু শেয়ার্ড ফাইল, §3 এ হুবহু লাইন)
- `.env.example`
- `README.md`
- `src/lib/events/register.js`
- `src/lib/nav.config.js`

## 3. Shared edits (exact before / after)

**`src/lib/events/register.js`**
```diff
-export {};
+import "../referral/handlers.js"; // ফেজ ৫: কমিশন (invoice.created / invoice.cancelled / payment.refunded)
+
```

**`src/lib/nav.config.js`** — `NAV_ITEMS`
```diff
-  { id: "referral",     href: "/dashboard/referral",     label: "কমিশন",          module: "referral",  permission: "referral.view",   built: false },
-  { id: "accounts",     href: "/dashboard/accounts",     label: "হিসাব",          module: "accounts",  permission: "accounts.view",   built: false },
+  { id: "referral",     href: "/dashboard/referral",     label: "কমিশন",          module: "referral",  permission: "referral.view",   built: true },
+  { id: "accounts",     href: "/dashboard/accounts",     label: "হিসাব",          module: "accounts",  permission: "accounts.view",   built: true },
+  // ক্যাশিয়ারের accounts.view নেই, তাই ক্যাশ ক্লোজিংয়ের আলাদা এন্ট্রি (accounts.cashClose)
+  { id: "cash-closing", href: "/dashboard/accounts/cash-closing", label: "ক্যাশ ক্লোজিং", module: "accounts", permission: "accounts.cashClose", built: true },
```
**`src/lib/nav.config.js`** — `SETTINGS_LINKS`
```diff
-  { id: "commission",       href: "/dashboard/settings/commission",       label: "কমিশন নীতি",          module: "referral",  permission: "settings.manage", built: false },
+  { id: "commission",       href: "/dashboard/settings/commission",       label: "কমিশন নীতি",          module: "referral",  permission: "settings.manage", built: true },
```
> `cash-closing` একটা **নতুন** আইটেম (বাকি সব শুধু `built` ফ্ল্যাগ)। আমি এটা নিজের `accounts` আইটেমের ঠিক পরে বসিয়েছি ("নিজের গ্রুপের শেষে" ধরে)। সম্পূর্ণ তালিকার শেষে চাইলে লাইনটা সরিয়ে নিন; বাদ দিলে ক্যাশিয়ার `/dashboard/accounts/cash-closing` এ শুধু সরাসরি URL এ যেতে পারবে (নেভে দেখবে না)।

**`.env.example`** (শেষে যোগ)
```diff
+
+# রিকনসিলিয়েশন cron (POST /api/v1/reconciliation/run, Authorization: Bearer <এই মান>)। ফাঁকা থাকলে বেয়ারার পথ বন্ধ।
+CRON_SECRET=
```

**`README.md`** (শেষে যোগ): "## ফেজ ৫: রেফারেল কমিশন ও হিসাব" সেকশন (ডেল্টা জিপের ফাইলে আছে)।

**`src/lib/permissions.js`**: বদলাইনি। `tests/unit/referral-permissions.test.mjs` প্রমাণ করে: `clinic_admin` সব; `accountant` এর `referral.*`/`accounts.*`; `cashier` এর `accounts.cashClose`; রিসেপশনিস্ট/ক্যাশিয়ারের `billing.create` (রেফারার পিকারের জন্য)। কোনো ঘাটতি পাইনি।

## 4. New dependencies and env vars
- নতুন dependency: **নেই**। `package.json` অপরিবর্তিত।
- Env: `CRON_SECRET` (ঐচ্ছিক; রিকনসিলিয়েশন cron এর বেয়ারার টোকেন)।

## 5. Permissions, events, routes/pages

- **নতুন permission: নেই** (বিদ্যমান `referral.view|manage|pay`, `accounts.view|manage|cashClose`, `settings.manage` ব্যবহৃত)।
- **Events handled** (emit করি না): `invoice.created {ctx, invoice}`, `invoice.cancelled {ctx, invoice, reason}`, `payment.refunded {ctx, invoice, payment}`। `payment.refunded` এ `payment._id` দিয়ে ডিডুপ হয়; ফিল্ড `amount` লাগে। হ্যান্ডলার throw করে না, মডিউল `referral` বন্ধ থাকলে কিছু করে না।
- **API**: `referrers` (GET লিস্ট/`?active=1`, POST), `referrers/[id]` (GET/PATCH/DELETE — ইতিহাস থাকলে DELETE 409), `commissions` (GET + `?format=csv`), `commissions/payouts` (GET/POST), `commissions/statement` (GET), `expenses` (GET/POST + csv), `expenses/[id]` (PATCH/DELETE), `cash-closings` (GET/POST), `cash-closings/[id]/reopen` (POST), `reconciliation` (GET), `reconciliation/run` (POST/GET, সেশন বা Bearer), `reconciliation/[id]` (PATCH কারণ), `reports/[type]` (`income-expense|profit-loss|due-list|referrer-payables|doctor-discounts`, `?format=csv`), `settings/commission` (GET/PATCH), `settings/accounts` (GET/PATCH)।
- **Pages**: `/dashboard/referral` (+ `referrers`, `referrers/new`, `referrers/[id]`, `payout`, `payouts`, `statement`, `doctor-discounts`), `/dashboard/accounts` (+ `expenses`, `cash-closing`, `reports`, `reconciliation`), `/dashboard/settings/commission`।
- **ডেটা মডেল**: `Referrer`, `Commission`, `CommissionPayout`, `Expense`, `CashClosing`, `Reconciliation` (সব `tenantFields`, প্রতিটা ইনডেক্স `clinicId` দিয়ে শুরু)।

## 6. Contract deviations and requests to other phases

**Deviations (ছোট, ঘোষিত):**
1. নতুন মডিউল-সেটিংস কী `moduleSettings.accounts.expenseCategories` + `/api/v1/settings/accounts` — "সম্পাদনযোগ্য ক্যাটাগরি" রাখার জন্য। এর আলাদা `/dashboard/settings/accounts` পেজ নেই (এডিটর `/dashboard/accounts/expenses` এ), কারণ `SETTINGS_LINKS` এ এর কোনো এন্ট্রি আগে থেকে ঘোষিত নেই।
2. `GET /api/v1/referrers?active=1` `referral.view` **অথবা** `billing.create` থাকলে চলে (শুধু `{id,name,type}`), নইলে রিসেপশনিস্ট/ক্যাশিয়ারের কাছে পিকার সবসময় 403 হতো।
3. চুক্তি 5.3 এর মডেলগুলোর ওপর বাড়তি ফিল্ড (superset; কিছু বাদ/নাম বদল নেই): Commission এ `grossAmount, adjustment, refunds, recoveries, paidAmount, discountDoctor*, policy, ruleSnapshot, items`; CashClosing এ `status, history, counterLabel`; Reconciliation এ `signature, reason*`।
4. নতুন নেভ আইটেম `cash-closing` (§3)।
5. **`docs/PLAN.md` রিপোজিটরিতে নেই** (`docs/` এ শুধু `BUILD-CONTRACT.md`, `README.md`)। তাই "section 9.1" পড়তে পারিনি; রিকনসিলিয়েশনের পাঁচ চেক চুক্তি/টাস্ক বর্ণনা থেকে নিজে সংজ্ঞায়িত। PLAN.md এর সাথে মিলিয়ে নিন। আপলোড করা `BUILD-CONTRACT.md` রিপোর কপির চেয়ে পুরনো (`SETTINGS_LINKS` অংশ নেই); রিপোরটা অনুসরণ করেছি।

**Phase 4 কে অনুরোধ:**
- `invoice.created/cancelled`, `payment.refunded` ঠিক §6 এর payload সহ emit করুন; `invoice` = আপডেটের পরের অবস্থা (`status`, `total`, `referrer`, `discount.*`, `items[].category` ছাড়া — ক্যাটাগরি আমি Test থেকে আনি); `payment` এ `_id`, `amount`।
- `Payment.date` ঢাকা-তারিখ স্ট্রিং, `Payment.receivedBy` ইউজার আইডি, ঐচ্ছিক `counterId` — ক্যাশ ক্লোজিং এগুলোর ওপর নির্ভর করে। ইনভয়েসের দিন = `createdAt` (ঢাকা)।
- আপনাদের ডাক্তার-ভিত্তিক ডিসকাউন্ট রিপোর্ট আমার ভিউয়ের সাথে একই নিয়মে গুনুক (বাতিল বাদ, `createdAt` ঢাকা-তারিখ, `discount.amount`), নইলে যোগফল মিলবে না।
- (ঐচ্ছিক) ক্যাশ ক্লোজ হওয়া দিনে নতুন পেমেন্ট ঠেকাতে `CashClosing{date,status:'closed'}` দেখতে পারেন; এখন শুধু রিকনসিলিয়েশনে ধরা পড়ে।
- পিকার `GET /api/v1/referrers?active=1` 403/404 পেলে লুকাবে।

**ইন্টিগ্রেটরকে:** `src/lib/accounts/invoice-access.js` এ Invoice/Payment পড়ার জন্য READ-ONLY ভিউ মডেল (`AccountsInvoiceView`/`AccountsPaymentView`, কালেকশন `invoices`/`payments`, `autoIndex:false`) আছে — নাম ইচ্ছে করে আলাদা, যাতে ফেজ ৪ এর `mongoose.models.Invoice` চাপা না পড়ে। চাইলে ফাইলের কমেন্ট অনুযায়ী আসল মডেলে বদলান (শুধু ওই একটা ফাইল)।

## 7. What I ran, exactly

| ধাপ | ফল |
|---|---|
| `npm install` | **ব্যর্থ/চলেনি** — নেটওয়ার্ক বন্ধ; `node_modules` তৈরি হয়নি। |
| `npm test` (`node_modules` ছাড়া, যেমন আছে) | ১৯৪ টেস্ট: **১৯২ পাস, ২ ফেল**। ফেল দুটো বেসলাইনের `events` টেস্ট (`ইভেন্ট: হ্যান্ডলার চলে…`, `ইভেন্ট: হ্যান্ডলার ছাড়া emit নিরাপদ…`): `register.js` এখন `referral/handlers.js` → `mongoose` ইমপোর্ট করে, আর `mongoose` ইনস্টল নেই। `npm install` এর পর এগুলো পাস করার কথা, কিন্তু **তা আমি যাচাই করিনি**। |
| `npm test` (অস্থায়ী `mongoose` **স্টাব** + `/opt/npm-tools` এর `zod` সিমলিঙ্ক করে, জিপে নেই) | ১৯৪/১৯৪ পাস (বেসলাইন ৯০ + ফেজ ৫ এর ১০৪)। স্টাব শুধু প্রমাণ করে মডিউলগুলো লোড হয় ও ইমপোর্ট-গ্রাফে `next/*` নেই; এটা আসল mongoose এর আচরণ **নয়**। |
| `npm run build` | **চালানো হয়নি** (Next.js ইনস্টল নেই)। |
| ইন্টিগ্রেশন (`referral-integration`, `accounts-integration`) | **চালানো হয়নি**। `node --check` পাস; `MONGODB_URI_TEST` ছাড়া `npm run test:integration` এ ৬টা (বেসলাইনসহ) skip। MongoDB এর বিপরীতে কখনো চলেনি — প্রথম রানে ফেল করতে পারে, ফেল হলে আউটপুট পাঠান। |
| স্ট্যাটিক যাচাই | সব ৬৩টা নতুন JS/JSX ফাইল esbuild দিয়ে পার্স; প্রতিটা `@/`/relative import ফাইল ও named export সহ মেলানো (২টা "MISSING" আসলে `invoice-access.js` এর কমেন্টের লাইন)। |
| zod ভ্যালিডেটর | `/opt/npm-tools` এর zod দিয়ে হাতে স্মোক-টেস্ট (বৈধ/অবৈধ ইনপুট)। |
| `npm run dev` এ ম্যানুয়াল ফ্লো | **করা হয়নি**; কোনো পেজ ব্রাউজারে দেখা হয়নি। |

## 8. Known issues / gaps
- উপরে যা চালানো হয়নি তা সবই অযাচাই: বিশেষ করে Mongoose আপডেট অপারেটর (`$push` + `arrayFilters`, `$elemMatch` পজিশনাল `$`), `upsert`, `aggregate`, Next রুট/পেজ কম্পাইল, HeroUI কম্পোনেন্ট প্রপস।
- পেআউট "ঠিক একবার" compare-and-set ও রোলব্যাক দিয়ে (ট্রানজেকশন নয়); রোলব্যাক নিজেই ব্যর্থ হলে লগে `[referral] পেআউট রোলব্যাক ব্যর্থ` আসে — ম্যানুয়াল দেখতে হবে।
- আগেই settled হওয়া ডাক্তার-কর্তন ইনভয়েস বাতিলে ফেরত যায় না; আংশিক রিফান্ডে ডাক্তার-অংশ বদলায় না।
- রিকনসিলিয়েশনের `details` এ প্রত্যাশিত/প্রকৃত মান কাঁচা সংখ্যা (বেশিরভাগ পয়সা, "রেকর্ড নেই" ধরনের ক্ষেত্রে ১/০ গণনা)। প্রতি চেকে সর্বোচ্চ ৫০টি বিবরণ।
- cron এন্ডপয়েন্ট প্রতি ক্লিনিকের নিজস্ব হোস্টে কল করতে হয়; সব ক্লিনিক একসাথে চালানোর এন্ডপয়েন্ট নেই।
- ডেটা-সীমা: রিপোর্ট/তালিকায় নিরাপত্তা-সীমা (যেমন ১০,০০০–২০,০০০ সারি); বড় ক্লিনিকে বছরের রিপোর্ট ধীর হতে পারে (পেমেন্ট DB-তে গ্রুপ হয়, খরচ/পেআউট JS এ)।
- ক্যাশ ক্লোজিংয়ে নগদ খরচ ড্রয়ার থেকে বাদ যায় না (স্পেক: শুধু পেমেন্ট)।
- UI এ নিশ্চিতকরণ `window.confirm` দিয়ে।
