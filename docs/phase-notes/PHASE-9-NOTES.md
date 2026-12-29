# PHASE 9 NOTES: সাবস্ক্রিপশন, নিরাপত্তা, ডিপ্লয়

## 1. Summary

**কাজ করে (কোড লেখা; unit টেস্ট সবুজ):** সাবস্ক্রিপশন পিরিয়ড/স্ট্যাটাস/তালিকা লজিক, রেট-লিমিটার লজিক, CSP/হেডার, CSRF চেক, internal-auth, পাসওয়ার্ড নীতি, ZIP লেখক (`unzip -t` দিয়ে যাচাই), এক্সপোর্ট কলাম-নকশা, domain-check লজিক।

**লেখা হয়েছে কিন্তু এই পরিবেশে চালানো যায়নি (নিচে §7):** সব API রুট, সব পেজ/JSX, Mongoose মডেল, সার্ভিস (subscription, staff, reset, export), `auth.js` এর নতুন অপশন, Dockerfile/compose/Caddyfile, শেল স্ক্রিপ্ট (শুধু `bash -n`), ইন্টিগ্রেশন টেস্ট।

প্রধান ফিচার:
1. **সাবস্ক্রিপশন:** `/super-admin/subscriptions` (ফিল্টার: all/upcoming/overdue/grace/expired/suspended/no_expiry, সার্চ, "শীঘ্রই শেষ" এর দিন-সংখ্যা), `/super-admin/subscriptions/[clinicId]` (পেমেন্ট ফর্ম, স্থগিত/চালু, ইতিহাস, এক্সপোর্ট)। নবায়ন: মেয়াদ থাকলে তার পরের দিন থেকে, নইলে আজ থেকে; `expiresAt` আপডেট `$max` দিয়ে (কমে না)। স্থগিত/চালু অডিটেড (কারণ বাধ্যতামূলক)।
2. **এক্সপোর্ট:** `GET /api/v1/export` (`settings.manage`) ও `GET /api/super-admin/clinics/[id]/export`। patients, invoices, payments, tests, doctors, commissions CSV + README + manifest। স্ট্রিম, `scoped()`, অডিট (start/done), ১০ মিনিটে ৩ বার।
3. **নিরাপত্তা:** লগইন লকআউট (মেমরি+Mongo), হেডার/CSP, CSRF middleware, কুকি, পাসওয়ার্ড পরিবর্তন পেজ, `/dashboard/staff` (তৈরি, রোল, নিষ্ক্রিয়/সক্রিয়, রিসেট লিংক, `maxStaff` সীমা), `docs/SECURITY.md`।
4. **domain-check:** `GET /api/internal/domain-check?domain=`।
5. **ডিপ্লয় কিট:** `deploy/*`, `GET /api/health`, `docs/DEPLOY.md` (বাংলা)।
6. **নেভ/পারমিশন:** `staff` built: true। `staff.manage` শুধু `clinic_admin`/`super_admin` (`*` দিয়ে); অন্য রোলে দেওয়া হয়নি (ইচ্ছাকৃত, নিচে §6)।

## 2. Files

**Added:**
- Models: `src/lib/models/SubscriptionPayment.js`, `RateLimit.js`, `PasswordResetToken.js`
- `src/lib/subscription/{period,status,rows,format,service}.js`
- `src/lib/security/{rate-limit,rate-limit-mongo,limiter,login-guard,headers,csrf,internal-auth,password-policy,tokens,ids}.js`
- `src/lib/staff/{service,reset,index}.js`
- `src/lib/ops/{zip,export-spec,export-service,export-guard,export-response,domain-check,domain-lookup}.js`
- `src/lib/validators/{subscription,staff}.js`
- API: `src/app/api/health/route.js`, `api/internal/domain-check/route.js`, `api/reset-password/route.js`, `api/v1/export/route.js`, `api/v1/staff/route.js`, `api/v1/staff/[id]/route.js`, `api/v1/staff/[id]/reset-link/route.js`, `api/super-admin/subscriptions/route.js`, `…/[clinicId]/route.js`, `…/[clinicId]/payments/route.js`, `…/[clinicId]/suspend/route.js`, `…/[clinicId]/reactivate/route.js`, `api/super-admin/clinics/[id]/export/route.js`
- Pages: `src/app/super-admin/subscriptions/page.jsx`, `…/[clinicId]/page.jsx`, `super-admin/password/page.jsx`, `dashboard/staff/page.jsx`, `dashboard/account/password/page.jsx`, `dashboard/settings/export/page.jsx`, `reset-password/[token]/page.jsx`
- Components: `src/components/security/ChangePasswordForm.jsx`, `staff/{StaffManager,ResetPasswordForm}.jsx`, `subscription/SubscriptionActions.jsx`
- Deploy: `deploy/{Dockerfile,docker-compose.yml,Caddyfile,.env.production.example,mongo-init.sh}`, `deploy/scripts/{backup.sh,restore.sh,restore-test.sh,sync-indexes.mjs,seed-demo.mjs,_env.mjs}`, `public/.gitkeep`
- Docs: `docs/SECURITY.md`, `docs/DEPLOY.md`, this file
- Tests: unit `subscription-{period,status,rows,format}`, `security-{ratelimit,headers}`, `ops-{zip-export,domain-permissions}`; integration `ops-security.test.mjs`

**Modified (shared):** `next.config.mjs`, `src/middleware.js`, `src/lib/auth.js`, `src/app/api/auth/[...all]/route.js`, `src/components/LoginForm.jsx`, `src/lib/nav.config.js`, `src/app/super-admin/layout.jsx`, `.env.example`, `README.md`.

## 3. Shared edits (exact)

`git diff --no-index` সম্পূর্ণ ডিফ ডেল্টা জিপে নেই; নিচে প্রতিটার সারাংশ। ইন্টিগ্রেটর বেসলাইনের সাথে `diff` করে মিলিয়ে নিন।

- **`src/lib/nav.config.js`**: (a) `staff` আইটেমে `built: false` → `built: true`। (b) `NAV_ITEMS` এর শেষে (settings এর পর) যোগ: `{ id: "password", href: "/dashboard/account/password", label: "পাসওয়ার্ড", module: null, permission: "dashboard.view", built: true }`। (c) `SETTINGS_LINKS` এর শেষে যোগ: `{ id: "export", href: "/dashboard/settings/export", label: "ডেটা এক্সপোর্ট (ZIP)", module: null, permission: "settings.manage", built: true }`। অন্য ফেজ একই অ্যারের শেষে যোগ করলে শুধু কমা/ক্রম মেলান।
- **`src/lib/auth.js`**: import `idVariants`; `user.additionalFields.disabled` (boolean, `input:false`); `session.updateAge`; নতুন `advanced` (secure কুকি, prefix `diag`, httpOnly, lax), `rateLimit`, `databaseHooks.session.create.before` (নিষ্ক্রিয় ইউজারের সেশন তৈরি বাতিল)। বিদ্যমান লাইন মোছা হয়নি।
- **`src/app/api/auth/[...all]/route.js`**: import `guardedSignIn`; `POST` এ `/sign-in/email` হলে `guardedSignIn(req, handlers.POST)`।
- **`src/middleware.js`**: import `checkCsrf, csrfAppliesTo`; `pathname` এর পরে ১৩ লাইনের CSRF ব্লক (`/api/*` এ, `/api/auth`, `/api/internal` বাদে)। বাকি লজিক অপরিবর্তিত।
- **`next.config.mjs`**: পুরো ফাইল প্রতিস্থাপিত (ছোট ফাইল): `output: "standalone"`, `poweredByHeader:false`, `headers()` যোগ; `serverExternalPackages` একই।
- **`src/components/LoginForm.jsx`**: `err` ব্লকে: 429 হলে সার্ভারের বার্তা দেখায়।
- **`src/app/super-admin/layout.jsx`**: নেভে দুটো `<Link>` যোগ (সাবস্ক্রিপশন, পাসওয়ার্ড)।
- **`.env.example`**: শেষে `INTERNAL_SECRET`, `TRUST_PROXY`।
- **`README.md`**: শেষে "ফেজ ৯" সেকশন।
- `permissions.js`, `register.js`, `package.json`: **অপরিবর্তিত।**

## 4. Dependencies / env

- নতুন dependency: **নেই** (ZIP লেখক নিজে লেখা, `node:zlib`; CRC নিজস্ব)।
- Env: `INTERNAL_SECRET` (≥১৬ অক্ষর; domain-check), `TRUST_PROXY` (0/1)। deploy এর জন্য `deploy/.env.production.example` এর বাকিগুলো।

## 5. Permissions, events, routes

- নতুন পারমিশন স্ট্রিং নেই (`staff.manage`, `settings.manage` ব্যবহৃত)। ইভেন্ট emit/handle: নেই।
- অডিট action: `subscription.payment|suspend|reactivate`, `clinic.export.start|done`, `staff.create|rename|role_change|deactivate|reactivate|reset_link|password_reset`। (সুপার-অ্যাডমিনের কাজ টার্গেট ক্লিনিকের `clinicId` এ লেখা হয়, `role: super_admin`।)
- রুট/পেজ: §2 তালিকা।

## 6. Contract deviations & requests

- **`staff.manage` অন্য রোলে দেওয়া হয়নি।** সেকশন ৭ এ "Add staff.manage grants" ছিল; স্টাফ তৈরি/রোল বদল প্রিভিলেজ-এসকেলেশনের পথ, তাই শুধু `clinic_admin` (`*`)। পরিবর্তন দরকার হলে `permissions.js` এ এক লাইন।
- **`SubscriptionPayment` এ `tenantFields` spread নেই** (কন্ট্রাক্ট ৫.৭: ক্লিনিক ইউজারের scoping নেই)। `clinicId` প্রথম ইনডেক্সে, অ্যাক্সেস শুধু super-admin রুটে, ক্লিনিক পাশের কোয়েরি `scoped()` দিয়ে।
- **Better Auth `user` কালেকশন Mongoose মডেল নয়:** `scoped()` প্রযোজ্য নয়; `src/lib/staff/service.js` এ প্রতিটা কোয়েরিতে `clinicId` বাধ্যতামূলক (IDOR টেস্ট আছে)।
- এক্সপোর্ট invoices/payments/commissions পড়ে কালেকশন-নাম ধরে (`invoices`, `payments`, `commissions` = Mongoose ডিফল্ট বহুবচন) `strict:false` রিড-মডেলে (`scoped()` দিয়ে)। **Request to Phase 4/5:** আপনাদের মডেল কাস্টম কালেকশন নাম বা ভিন্ন ফিল্ড ব্যবহার করলে `src/lib/ops/export-spec.js` এর `EXPORT_DATASETS` মেলান (কলাম কন্ট্রাক্ট ৫.২/৫.৩ অনুযায়ী)।
- **Request to Phase 1 owner (ঐচ্ছিক):** `tenant/resolve.js` এর ক্যাশ Map আকারে সীমাহীন (SECURITY.md §৭)।
- মূল পেজ `dynamic` কনফিগ পেজেই (route.js এ কোনো non-handler এক্সপোর্ট নেই)।

## 7. কী চালিয়েছি / চালাইনি (সৎ হিসাব)

পরিবেশ: Node 22, **`node_modules` নেই, নেটওয়ার্ক বন্ধ, MongoDB/Docker/Caddy নেই।**

| ধাপ | ফল |
|---|---|
| `npm install` | **চালাইনি** (নেটওয়ার্ক নেই) |
| `npm test` | **চালিয়েছি: ১৫৪ টেস্ট, ১৫৪ পাস, ০ ফেল** (বেসলাইনের ৯০+ আগের টেস্টসহ) |
| `npm run build` | **চালাইনি।** তাই কোনো JSX/`@/` import/Next কনফিগ যাচাই হয়নি। `node --check` দিয়ে শুধু `.js/.mjs` এর সিনট্যাক্স দেখেছি; `.jsx` ফাইল কোনো কম্পাইলারে যায়নি। |
| `npm run test:integration` | **চালাইনি।** `mongoose` নেই বলে বেসলাইনের ইন্টিগ্রেশন টেস্টও এখানে `ERR_MODULE_NOT_FOUND` দেয়। আমার `tests/integration/ops-security.test.mjs` (লকআউট+Mongo টিকে থাকা, স্টাফ সীমা/IDOR/শেষ অ্যাডমিন, রিসেট লিংক, এক্সপোর্ট tenant-scope+অডিট, domain-check, পেমেন্ট scope/`$max`) লেখা আছে, **কখনো চালানো হয়নি**; প্রথম চালানোয় ছোটখাটো ফেল আসতে পারে। |
| ZIP | `unzip -t` ও `zipinfo` দিয়ে বাস্তব `unzip` এ যাচাই করেছি (বাংলা ফাইলের নামসহ) ✔ |
| শেল স্ক্রিপ্ট | `bash -n` সিনট্যাক্স ✔; কখনো চালাইনি (docker/mongo নেই) |
| Docker/compose/Caddy | **কোনোটাই বিল্ড/চালাইনি।** Caddy এর `on_demand_tls { ask … }` গ্লোবাল অপশনের রূপ আপনার Caddy ভার্সনের ডকে মিলিয়ে নিন (সাম্প্রতিক ভার্সনে বদলেছে বলে মনে পড়ে)। |
| ব্রাউজারে ম্যানুয়াল ফ্লো | **করিনি** |

**অযাচাইকৃত অনুমান (সবচেয়ে ঝুঁকিপূর্ণ আগে):**
1. Better Auth API: `auth.$context` → `password.hash`; `databaseHooks.session.create.before` এ `false` ফেরত দিলে সেশন বাতিল; `advanced.cookiePrefix/useSecureCookies/defaultCookieAttributes`; `rateLimit.customRules`; ক্লায়েন্টের `changePassword({revokeOtherSessions})`; `user.additionalFields.disabled` রিড। ইনস্টল করা ভার্সনের ডকের সাথে মেলান।
2. Better Auth Mongo অ্যাডাপ্টারে `user._id`/`session.userId`/`account.userId` ObjectId না স্ট্রিং: কোড দুটোই খোঁজে (`idVariants`), কিন্তু বাস্তবে যাচাই হয়নি। `account` এ credential পাসওয়ার্ড ফিল্ডের নাম `password` ধরেছি।
3. `Model.find().cursor()` ও `strict:false` রিড-মডেল দিয়ে `scoped()`।
4. `ReadableStream` এ `Response` বডি স্ট্রিম, Next 15 এর `params` Promise।

## 8. Known issues / সীমা

- CSP এ `'unsafe-inline'` (script ও style); nonce ভবিষ্যৎ কাজ।
- লিমিটার atomic নয় (একাধিক ইনস্ট্যান্সে সীমার কিছু বেশি চেষ্টা ঢুকতে পারে)।
- সাবস্ক্রিপশন পেমেন্ট সংশোধন/বাতিলের UI নেই (append-only)। দুজন সুপার-অ্যাডমিন একসাথে নবায়ন করলে পিরিয়ড ওভারল্যাপ সম্ভব।
- ক্লিনিক স্ট্যাটাস ক্যাশ ৬০ সেকেন্ডের, তাই স্থগিত/চালু সর্বোচ্চ ১ মিনিটে কার্যকর (একক ইনস্ট্যান্সে `invalidateClinicCache()` তাৎক্ষণিক)।
- ZIP64 নেই (৪GB/ফাইল সীমা)। এক্সপোর্টে আংশিক ব্যর্থতায় স্ট্রিম মাঝপথে কেটে যায় (ডাউনলোড অসম্পূর্ণ দেখায়), `clinic.export.done` অডিট তখন লেখা হয় না।
- Super Admin পাসওয়ার্ড রিসেট UI নেই; ২FA নেই।
- `restore.sh` ডাটাবেস `--drop` করে ফেরায়; অ্যাপ বন্ধ রেখে চালানো হয়।
- ইমেইল-সার্ভার নেই বলে রিসেট লিংক অ্যাডমিন হাতে পাঠায়।
