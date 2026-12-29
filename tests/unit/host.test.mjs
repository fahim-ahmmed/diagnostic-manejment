import test from "node:test";
import assert from "node:assert/strict";
import { parseHost } from "../../src/lib/tenant/host.js";

const env = { rootDomain: "yourapp.com", adminHost: "admin.yourapp.com" };

test("admin host", () => {
  assert.equal(parseHost("admin.yourapp.com", env).type, "admin");
});

test("root host and www", () => {
  assert.equal(parseHost("yourapp.com", env).type, "root");
  assert.equal(parseHost("www.yourapp.com", env).type, "root");
});

test("clinic subdomain", () => {
  const p = parseHost("Fahim.yourapp.com", env);
  assert.equal(p.type, "subdomain");
  assert.equal(p.slug, "fahim");
});

test("reserved and nested subdomains are unknown", () => {
  assert.equal(parseHost("api.yourapp.com", env).type, "unknown");
  assert.equal(parseHost("a.b.yourapp.com", env).type, "unknown");
});

test("custom domain strips www and port", () => {
  const p = parseHost("www.fahimdiagnostic.com:3000", env);
  assert.equal(p.type, "custom");
  assert.equal(p.domain, "fahimdiagnostic.com");
});

test("local dev with port", () => {
  const dev = { rootDomain: "localhost:3000", adminHost: "admin.localhost:3000" };
  assert.equal(parseHost("admin.localhost:3000", dev).type, "admin");
  assert.equal(parseHost("fahim.localhost:3000", dev).slug, "fahim");
  assert.equal(parseHost("localhost:3000", dev).type, "root");
});

test("empty host is unknown", () => {
  assert.equal(parseHost("", env).type, "unknown");
});
