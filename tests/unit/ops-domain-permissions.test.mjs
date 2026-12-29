import test from "node:test";
import assert from "node:assert/strict";
import { isKnownDomain, normalizeDomainParam } from "../../src/lib/ops/domain-check.js";
import { hasPermission } from "../../src/lib/permissions.js";
import { NAV_ITEMS, SETTINGS_LINKS, visibleNav } from "../../src/lib/nav.config.js";

const env = { rootDomain: "yourapp.com", adminHost: "admin.yourapp.com" };
const clinics = { slugs: new Set(["fahim"]), domains: new Set(["fahimdiagnostic.com"]) };
const lookup = async ({ slug, domain }) => (slug ? clinics.slugs.has(slug) : clinics.domains.has(domain) || clinics.domains.has(`www.${domain}`) );
const ask = (d) => isKnownDomain(d, { ...env, lookup });

test("domain-check: পরিচিত হোস্টে true", async () => {
  assert.equal(await ask("admin.yourapp.com"), true);
  assert.equal(await ask("yourapp.com"), true);
  assert.equal(await ask("www.yourapp.com"), true);
  assert.equal(await ask("fahim.yourapp.com"), true);
  assert.equal(await ask("FAHIM.yourapp.com."), true);
  assert.equal(await ask("fahimdiagnostic.com"), true);
  assert.equal(await ask("www.fahimdiagnostic.com"), true);
});

test("domain-check: অজানা/বিপজ্জনক হোস্টে false", async () => {
  for (const d of ["evil.com", "nobody.yourapp.com", "a.b.yourapp.com", "api.yourapp.com", "random.fahimdiagnostic.com",
    "yourapp.com.evil.com", "127.0.0.1", "localhost", "", null, undefined, "fahim.yourapp.com:443", "fahim.yourapp.com/x", "a b.com", "x".repeat(300) + ".com"]) {
    assert.equal(await ask(d), false, String(d));
  }
});

test("domain-check: ROOT_DOMAIN এ পোর্ট থাকলেও (লোকাল) মেলে", async () => {
  const r = await isKnownDomain("fahim.localhost", { rootDomain: "localhost:3000", adminHost: "admin.localhost:3000", lookup });
  assert.equal(r, true);
});

test("normalizeDomainParam", () => {
  assert.equal(normalizeDomainParam(" Fahim.Example.COM. "), "fahim.example.com");
  assert.equal(normalizeDomainParam("1.2.3.4"), null);
  assert.equal(normalizeDomainParam(["a.com"]), null);
});

test("staff.manage শুধু clinic_admin (ও super_admin) এর", () => {
  assert.equal(hasPermission("clinic_admin", "staff.manage"), true);
  assert.equal(hasPermission("super_admin", "staff.manage"), true);
  for (const r of ["receptionist", "cashier", "lab_tech", "doctor", "accountant", "nurse"]) {
    assert.equal(hasPermission(r, "staff.manage"), false, r);
    assert.equal(hasPermission(r, "settings.manage"), false, r); // এক্সপোর্ট settings.manage এ আটকানো
  }
});

test("নেভ: স্টাফ built, শুধু অ্যাডমিন দেখে; পাসওয়ার্ড সবার", () => {
  const clinic = { modules: {} };
  const ids = (role) => visibleNav(clinic, role).map((i) => i.id);
  assert.ok(ids("clinic_admin").includes("staff"));
  assert.ok(!ids("cashier").includes("staff"));
  assert.ok(ids("cashier").includes("password"));
  assert.ok(NAV_ITEMS.find((i) => i.id === "staff").built);
  assert.ok(SETTINGS_LINKS.find((i) => i.id === "export").built);
});
