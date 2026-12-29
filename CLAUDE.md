# Project rules (Diagnostic SaaS)

- Read docs/PLAN.md before any task. Build one phase at a time.
- Stack: Next.js App Router, JavaScript (JSX, no TypeScript), HeroUI, MongoDB/Mongoose, Better Auth.
- Multi-tenant: EVERY DB query for clinic data goes through src/lib/db/scoped.js. Never call Model.find({}) directly on tenant data.
- EVERY API route: session -> clinicId match -> requireModule -> requirePermission (see src/lib/tenant/guards.js).
- Money: integers in paisa everywhere (DB, API, calculations). Convert with src/lib/money.js only at the UI edge. Never floats.
- Next.js route.js files may export only HTTP handlers (GET/POST/...). Put shared helpers in src/lib.
- Invoices are locked after creation: corrections via adjustments + audit log. Discounts are percent-based and always attributed to the doctor who wrote them (discountDoctorId). Every invoice prints 2 copies (customer + office); templates are per-clinic config (invoiceTemplates), versioned, never hard-coded. All money/discount/commission math lives only in lib/billing/calc.js with unit tests. Lab reports need entry + separate approval; approved reports are immutable (corrections = new version). Add a daily reconciliation check (section 9.1).
- Never fork code per clinic. Differences come from clinic config (modules, theme, settings).
- New feature = new module with a flag in src/lib/config/modules.config.js, off by default.
- Write an integration test for tenant isolation for each new module.
- Files under src/lib that are unit-tested must use relative imports with .js extensions (no "@/" alias, no next/* imports).
- When changing existing files, show the complete full code of each changed file with its path.
- UI text Bangla-first.
