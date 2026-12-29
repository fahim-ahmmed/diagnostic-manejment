import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_INVOICE_TEMPLATE, LABEL_DEFAULTS, PRESET_KEYS, SHOW_KEYS, applyPreset, normalizeTemplateConfig, paperSpec, resolvePaper,
} from "../../src/lib/billing/template-config.js";
import { getTemplateDefault } from "../../src/lib/templates/registry.js";
import "../../src/lib/billing/template-default.js";

test("ডিফল্ট টেমপ্লেট নিবন্ধিত (type invoice)", () => {
  const d = getTemplateDefault("invoice");
  assert.equal(d.labels.title, "ইনভয়েস");
  assert.equal(d.show.qr, false);
  assert.deepEqual(d, JSON.parse(JSON.stringify(DEFAULT_INVOICE_TEMPLATE)));
});

test("normalize: খালি ইনপুট = ডিফল্ট, ত্রুটি নেই", () => {
  for (const input of [undefined, null, {}, [], "x"]) {
    const r = normalizeTemplateConfig(input);
    assert.equal(r.ok, true);
    assert.deepEqual(r.config, DEFAULT_INVOICE_TEMPLATE);
  }
});

test("normalize: লেবেল রিনেম ও খালি লেবেল ডিফল্টে ফেরে", () => {
  const r = normalizeTemplateConfig({ labels: { title: "মানি রিসিট", due: "   " } });
  assert.equal(r.config.labels.title, "মানি রিসিট");
  assert.equal(r.config.labels.due, LABEL_DEFAULTS.due);
});

test("normalize: ভুল মানে ত্রুটি + নিরাপদ ডিফল্ট", () => {
  const r = normalizeTemplateConfig({ paper: "B7", style: { fontSize: 40, primaryColor: "red", tableStyle: "x" }, logo: { mode: "custom", data: "http://evil/x.png" } });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 4);
  assert.equal(r.config.paper, DEFAULT_INVOICE_TEMPLATE.paper);
  assert.equal(r.config.style.fontSize, 12);
  assert.equal(r.config.style.primaryColor, "");
  assert.equal(r.config.style.tableStyle, "grid");
  assert.equal(r.config.logo.mode, "theme"); // কাস্টম কিন্তু বৈধ ডেটা নেই
});

test("normalize: বৈধ লোগো, রং, ফোন সীমা, টগল", () => {
  const logo = "data:image/png;base64,iVBORw0KGgo=";
  const r = normalizeTemplateConfig({
    logo: { mode: "custom", data: logo }, phones: ["017", " ", "018", "019", "016", "015"], style: { primaryColor: "#1D4ED8", fontSize: 14 },
    show: { qr: true, barcode: "yes" },
  });
  assert.equal(r.ok, true);
  assert.equal(r.config.logo.data, logo);
  assert.deepEqual(r.config.phones, ["017", "018", "019", "016"]);
  assert.equal(r.config.style.primaryColor, "#1d4ed8");
  assert.equal(r.config.show.qr, true);
  assert.equal(r.config.show.barcode, false); // বুলিয়ান নয়, ডিফল্ট
});

test("প্রিসেট: চারটাই, কাগজ/স্টাইল বদলায়, লেখা অক্ষত", () => {
  assert.deepEqual(PRESET_KEYS, ["classic", "compact", "modern", "thermal"]);
  const base = normalizeTemplateConfig({ tagline: "আমাদের সেবা", labels: { title: "মানি রিসিট" } }).config;
  const th = applyPreset(base, "thermal");
  assert.equal(th.paper, "thermal80");
  assert.equal(th.style.tableStyle, "plain");
  assert.equal(th.show.barcode, true);
  assert.equal(th.tagline, "আমাদের সেবা");
  assert.equal(th.labels.title, "মানি রিসিট");
  assert.equal(applyPreset(base, "compact").paper, "A5");
  assert.equal(applyPreset(base, "modern").style.tableStyle, "striped");
  assert.equal(applyPreset(base, "nope"), base);
  for (const k of SHOW_KEYS) assert.equal(typeof th.show[k], "boolean");
});

test("কাগজের মাপ: A4/A5/৮০/৫৮", () => {
  assert.equal(paperSpec("A4").page, "A4");
  assert.equal(paperSpec("A5").page, "A5");
  assert.deepEqual([paperSpec("thermal80").page, paperSpec("thermal80").thermal, paperSpec("thermal80").widthMm], ["80mm auto", true, 80]);
  assert.deepEqual([paperSpec("thermal58").page, paperSpec("thermal58").narrow, paperSpec("thermal58").widthMm], ["58mm auto", true, 58]);
  assert.equal(paperSpec("???").key, "A4");
  for (const p of ["A4", "A5", "thermal80", "thermal58"]) {
    const s = paperSpec(p);
    assert.ok(s.widthMm - 2 * parseFloat(s.margin) > 40, `${p} এ ছাপার জায়গা আছে`);
  }
});

test("resolvePaper: টেমপ্লেট → ক্লিনিক ডিফল্ট → A4", () => {
  assert.equal(resolvePaper({ paper: "A5" }, "thermal80"), "A5");
  assert.equal(resolvePaper({ paper: "" }, "thermal80"), "thermal80");
  assert.equal(resolvePaper({}, undefined), "A4");
  assert.equal(resolvePaper({ paper: "zzz" }, "bogus"), "A4");
});
