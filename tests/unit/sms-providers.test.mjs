// গেটওয়ে অ্যাডাপ্টার: নকল fetch দিয়ে শুধু রিকোয়েস্ট তৈরি ও রেসপন্স পার্সিং যাচাই।
// আসল গেটওয়ের সাথে পরীক্ষা নয়।
import test from "node:test";
import assert from "node:assert/strict";
import { createConsoleProvider } from "../../src/lib/sms/providers/console.js";
import { createBulkSmsBdProvider } from "../../src/lib/sms/providers/bulksmsbd.js";
import { createGreenwebProvider } from "../../src/lib/sms/providers/greenweb.js";
import { getProvider, resolveSecret, resolveSenderId } from "../../src/lib/sms/providers/index.js";
import { to880 } from "../../src/lib/sms/providers/http.js";

function fakeFetch(reply, { status = 200, throws } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    if (throws) throw throws;
    return { status, ok: status >= 200 && status < 300, text: async () => (typeof reply === "string" ? reply : JSON.stringify(reply)) };
  };
  fn.calls = calls;
  return fn;
}

test("to880", () => {
  assert.equal(to880("01712345678"), "8801712345678");
  assert.equal(to880("8801712345678"), "8801712345678");
});

test("console: সবসময় সফল, লগ করে", async () => {
  const lines = [];
  const p = createConsoleProvider({ log: (l) => lines.push(l) });
  const r = await p.send({ to: "01712345678", text: "হ্যালো" });
  assert.equal(r.ok, true);
  assert.ok(r.providerRef);
  assert.equal(lines.length, 1);
});

test("bulksmsbd: সফল (202), বাংলা টেক্সট UTF-8 এ যায়", async () => {
  const f = fakeFetch({ response_code: 202, message_id: "m-1" });
  const p = createBulkSmsBdProvider({ apiKey: "K", senderId: "CLINIC", fetchImpl: f });
  const r = await p.send({ to: "01712345678", text: "আপনার সিরিয়াল ৫" });
  assert.deepEqual(r, { ok: true, providerRef: "m-1", error: null });
  const sent = new URLSearchParams(f.calls[0].init.body);
  assert.equal(sent.get("number"), "8801712345678");
  assert.equal(sent.get("senderid"), "CLINIC");
  assert.equal(sent.get("api_key"), "K");
  assert.equal(sent.get("message"), "আপনার সিরিয়াল ৫");
  assert.match(f.calls[0].init.headers["Content-Type"], /UTF-8/i);
});

test("bulksmsbd: ব্যর্থ কোড, কী/সেন্ডার না থাকা, নেটওয়ার্ক ত্রুটি", async () => {
  const bad = createBulkSmsBdProvider({ apiKey: "K", senderId: "S", fetchImpl: fakeFetch({ response_code: 1007 }) });
  const r1 = await bad.send({ to: "01712345678", text: "x" });
  assert.equal(r1.ok, false);
  assert.match(r1.error, /1007/);

  const f = fakeFetch({});
  const noKey = createBulkSmsBdProvider({ senderId: "S", fetchImpl: f });
  assert.equal((await noKey.send({ to: "01712345678", text: "x" })).ok, false);
  const noSender = createBulkSmsBdProvider({ apiKey: "K", fetchImpl: f });
  assert.equal((await noSender.send({ to: "01712345678", text: "x" })).ok, false);
  assert.equal(f.calls.length, 0, "কনফিগ ছাড়া নেটওয়ার্কে যায় না");

  const down = createBulkSmsBdProvider({ apiKey: "K", senderId: "S", fetchImpl: fakeFetch("", { throws: new Error("ECONNRESET") }) });
  const r2 = await down.send({ to: "01712345678", text: "x" });
  assert.equal(r2.ok, false);
  assert.match(r2.error, /ECONNRESET/);

  const html = createBulkSmsBdProvider({ apiKey: "K", senderId: "S", fetchImpl: fakeFetch("<html>502</html>", { status: 502 }) });
  assert.equal((await html.send({ to: "01712345678", text: "x" })).ok, false);
});

test("greenweb: Ok/Error রেসপন্স", async () => {
  const f = fakeFetch("Ok: Message Sent");
  const p = createGreenwebProvider({ apiKey: "T", fetchImpl: f });
  const r = await p.send({ to: "01712345678", text: "টেস্ট" });
  assert.equal(r.ok, true);
  const sent = new URLSearchParams(f.calls[0].init.body);
  assert.equal(sent.get("token"), "T");
  assert.equal(sent.get("to"), "8801712345678");
  assert.equal(sent.get("message"), "টেস্ট");

  const bad = createGreenwebProvider({ apiKey: "T", fetchImpl: fakeFetch("Error: Invalid token") });
  const r2 = await bad.send({ to: "01712345678", text: "x" });
  assert.equal(r2.ok, false);
  assert.match(r2.error, /Invalid token/);
  assert.equal((await createGreenwebProvider({ fetchImpl: f }).send({ to: "01712345678", text: "x" })).ok, false);
});

test("getProvider/resolveSecret: সেটিংস > নির্দিষ্ট env > সাধারণ env", () => {
  const env = { SMS_BULKSMSBD_API_KEY: "specific", SMS_API_KEY: "generic", SMS_SENDER_ID: "ENVSENDER" };
  assert.equal(resolveSecret({ provider: "bulksmsbd", secret: "own" }, env), "own");
  assert.equal(resolveSecret({ provider: "bulksmsbd" }, env), "specific");
  assert.equal(resolveSecret({ provider: "greenweb" }, env), "generic");
  assert.equal(resolveSecret({ provider: "greenweb" }, {}), "");
  assert.equal(resolveSenderId({ senderId: "" }, env), "ENVSENDER");
  assert.equal(resolveSenderId({ senderId: "MINE" }, env), "MINE");
  assert.equal(getProvider({ provider: "console" }, { env: {} }).name, "console");
  assert.equal(getProvider({ provider: "bulksmsbd" }, { env }).name, "bulksmsbd");
  assert.equal(getProvider({ provider: "greenweb" }, { env }).name, "greenweb");
  assert.equal(getProvider({ provider: "unknown" }, { env }).name, "console");
});
