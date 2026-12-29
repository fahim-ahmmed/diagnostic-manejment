import test from "node:test";
import assert from "node:assert/strict";
import { buildInvoiceView, copiesToPrint, dhakaTimeBn } from "../../src/lib/billing/print-model.js";
import { applyPreset, DEFAULT_INVOICE_TEMPLATE } from "../../src/lib/billing/template-config.js";
import { SAMPLE_INVOICE, SAMPLE_PAYMENTS } from "../../src/lib/billing/sample-invoice.js";

const clinic = {
  name: "ফাহিম ডায়াগনস্টিক",
  contact: { phone: "01700000000", address: "কুষ্টিয়া", email: "a@b.c" },
  theme: { primaryColor: "#0f766e", logo: "data:image/png;base64,AAAA", footerText: "ফুটার", headerText: "হেডার" },
  settings: { printSize: "A5" },
};

// কমিশনের তথ্য ইনভয়েসে ঢুকে গেলেও ছাপায় যেন না আসে তা যাচাইয়ে
const poisoned = {
  ...SAMPLE_INVOICE,
  commission: { amount: 987654, percent: 12 },
  commissionAmount: 987654,
  referrer: { ...SAMPLE_INVOICE.referrer, commission: 987654, commissionRule: { defaultPercent: 12 } },
};
const view = (copy, extra = {}) => buildInvoiceView({ invoice: poisoned, payments: SAMPLE_PAYMENTS, template: DEFAULT_INVOICE_TEMPLATE, clinic, copy, ...extra });

test("কমিশন কোনো কপিতেই আসে না (হোয়াইটলিস্ট)", () => {
  for (const copy of ["customer", "office"]) {
    const json = JSON.stringify(view(copy));
    assert.equal(/commission|987654|৯৮৭৬৫৪/i.test(json), false, copy);
  }
});

test("গ্রাহক কপিতে ক্যাশিয়ার, রেফারার, ডিসকাউন্ট-ডাক্তার নেই", () => {
  const v = view("customer");
  assert.deepEqual(v.office, []);
  const all = JSON.stringify(v);
  assert.equal(all.includes("করিম এজেন্ট"), false);
  assert.equal(all.includes("রিনা বেগম"), false);
  // ভিজিটের ডাক্তার রোগীর অংশে থাকে, কিন্তু ডিসকাউন্ট-ডাক্তার হিসেবে লেবেলসহ নয়
  assert.equal(v.office.some((o) => o.label === "ডিসকাউন্ট দিয়েছেন"), false);
  assert.equal(v.copyLabel, "গ্রাহক কপি");
});

test("অফিস কপিতে ক্যাশিয়ার, রেফারার, ডিসকাউন্ট-ডাক্তার", () => {
  const v = view("office");
  assert.deepEqual(v.office.map((o) => o.label), ["ক্যাশিয়ার", "রেফারার", "ডিসকাউন্ট দিয়েছেন"]);
  assert.deepEqual(v.office.map((o) => o.value), ["রিনা বেগম", "করিম এজেন্ট", "ডাঃ সালমা খাতুন"]);
  assert.equal(v.copyLabel, "অফিস কপি");
});

test("টগল বন্ধ করলে অফিস কপিতেও লুকায়", () => {
  const tpl = { ...DEFAULT_INVOICE_TEMPLATE, show: { ...DEFAULT_INVOICE_TEMPLATE.show, cashier: false, referrer: false, discountDoctor: false } };
  const v = buildInvoiceView({ invoice: poisoned, payments: [], template: tpl, clinic, copy: "office" });
  assert.deepEqual(v.office, []);
});

test("ডিসকাউন্ট না থাকলে ডিসকাউন্ট-ডাক্তার ও লাইন নেই", () => {
  const inv = { ...poisoned, discount: { percent: 0, amount: 0, doctorName: "ডাঃ X" }, total: 275000, due: 75000 };
  const v = buildInvoiceView({ invoice: inv, payments: [], template: DEFAULT_INVOICE_TEMPLATE, clinic, copy: "office" });
  assert.equal(v.totals.some((t) => t.key === "discount"), false);
  assert.equal(v.office.some((o) => o.value === "ডাঃ X"), false);
});

test("মোট সারি: সাবটোটাল, ডিসকাউন্ট %, মোট, জমা, বাকি", () => {
  const v = view("customer");
  assert.deepEqual(v.totals.map((t) => t.key), ["subtotal", "discount", "total", "paid", "due"]);
  assert.match(v.totals[1].label, /\(১০%\)/);
  assert.equal(v.totals[1].value, "- ৳ ২৭৫");
  assert.equal(v.totals[2].value, "৳ ২,৪৭৫");
  const noPct = buildInvoiceView({ invoice: poisoned, template: { show: { discountPercent: false, due: false } }, clinic, copy: "customer" });
  assert.equal(noPct.totals.find((t) => t.key === "discount").label, "ডিসকাউন্ট");
  assert.equal(noPct.totals.some((t) => t.key === "due"), false);
});

test("পেমেন্ট মাধ্যম নিট (রিফান্ড বাদ) ও টগল", () => {
  const v = buildInvoiceView({
    invoice: poisoned, clinic, copy: "customer", template: DEFAULT_INVOICE_TEMPLATE,
    payments: [{ type: "payment", method: "cash", amount: 100000 }, { type: "refund", method: "cash", amount: 30000 }, { type: "payment", method: "bkash", amount: 5000 }],
  });
  assert.deepEqual(v.payments, [{ label: "ক্যাশ", value: "৳ ৭০০" }, { label: "বিকাশ", value: "৳ ৫০" }]);
  const off = buildInvoiceView({ invoice: poisoned, payments: SAMPLE_PAYMENTS, template: { show: { paymentMethod: false } }, clinic, copy: "customer" });
  assert.deepEqual(off.payments, []);
});

test("বাতিল ইনভয়েস: ওয়াটারমার্কের সংকেত, জমা/বাকি সারি নেই", () => {
  const v = buildInvoiceView({ invoice: { ...poisoned, status: "cancelled" }, payments: SAMPLE_PAYMENTS, template: DEFAULT_INVOICE_TEMPLATE, clinic, copy: "customer" });
  assert.equal(v.cancelled, true);
  assert.equal(v.totals.some((t) => t.key === "due" || t.key === "paid"), false);
  assert.deepEqual(v.payments, []);
});

test("ডুপ্লিকেট চিহ্ন", () => {
  assert.equal(view("customer", { isDuplicate: true }).isDuplicate, true);
  assert.equal(view("customer").isDuplicate, false);
});

test("হেডার ফলব্যাক: টেমপ্লেট খালি হলে ক্লিনিকের তথ্য; লোগো মোড", () => {
  const v = view("customer");
  assert.equal(v.header.nameBn, "ফাহিম ডায়াগনস্টিক");
  assert.equal(v.header.address, "কুষ্টিয়া");
  assert.deepEqual(v.header.phones, ["01700000000"]);
  assert.equal(v.header.headerText, "হেডার");
  assert.equal(v.footerText, "ফুটার");
  assert.equal(v.logo, clinic.theme.logo);
  const none = buildInvoiceView({ invoice: poisoned, template: { logo: { mode: "none" } }, clinic, copy: "customer" });
  assert.equal(none.logo, "");
  const own = buildInvoiceView({ invoice: poisoned, template: { clinicNameBn: "নতুন নাম", phones: ["017", "018"] }, clinic, copy: "customer" });
  assert.equal(own.header.nameBn, "নতুন নাম");
  assert.deepEqual(own.header.phones, ["017", "018"]);
});

test("লেবেল রিনেম প্রিন্টে প্রতিফলিত (ইনভয়েস → মানি রিসিট)", () => {
  const v = buildInvoiceView({ invoice: poisoned, template: { labels: { title: "মানি রিসিট" } }, clinic, copy: "customer" });
  assert.equal(v.title, "মানি রিসিট");
});

test("কাগজ: টেমপ্লেট না দিলে ক্লিনিকের printSize (A5)", () => {
  assert.equal(view("customer").paper, "A5");
  const th = buildInvoiceView({ invoice: poisoned, template: applyPreset({}, "thermal"), clinic, copy: "customer" });
  assert.equal(th.paper, "thermal80");
  assert.equal(th.spec.thermal, true);
  assert.equal(th.barcode, "INV-2026-000123");
});

test("রোগীর তথ্যের টগল (বয়স, লিঙ্গ, মোবাইল)", () => {
  const full = view("customer").patient.map((p) => p.label);
  assert.deepEqual(full, ["রোগী", "রোগী নং", "বয়স", "লিঙ্গ", "মোবাইল", "ডাক্তার"]);
  const tpl = { show: { patientAge: false, patientGender: false, patientPhone: false, doctor: false } };
  const min = buildInvoiceView({ invoice: poisoned, template: tpl, clinic, copy: "customer" }).patient.map((p) => p.label);
  assert.deepEqual(min, ["রোগী", "রোগী নং"]);
});

test("বারকোড: ASCII না হলে ক্রম নম্বর; QR শুধু টগলে", () => {
  const bn = { ...poisoned, invoiceNo: "ফাদিম-2026-000123", invoiceSeq: 123 };
  const v = buildInvoiceView({ invoice: bn, template: { show: { barcode: true, qr: true } }, clinic, copy: "customer" });
  assert.equal(v.barcode, "123");
  assert.equal(v.qr, "ফাদিম-2026-000123");
  assert.equal(view("customer").barcode, null);
  assert.equal(view("customer").qr, null);
});

test("কপি তালিকা: সেটিংস অনুযায়ী, ক্রম স্থির, ফাঁকা হলে দুটোই", () => {
  assert.deepEqual(copiesToPrint({ printCopies: ["customer", "office"] }), ["customer", "office"]);
  assert.deepEqual(copiesToPrint({ printCopies: ["office", "customer"] }), ["customer", "office"]);
  assert.deepEqual(copiesToPrint({ printCopies: ["office"] }), ["office"]);
  assert.deepEqual(copiesToPrint({ printCopies: [] }), ["customer", "office"]);
  assert.deepEqual(copiesToPrint({}), ["customer", "office"]);
  assert.deepEqual(copiesToPrint(undefined), ["customer", "office"]);
});

test("ঢাকার সময়: UTC+৬", () => {
  assert.equal(dhakaTimeBn("2026-12-06T08:30:00Z"), "১৪:৩০");
  assert.equal(dhakaTimeBn("2026-12-06T18:05:00Z"), "০০:০৫");
  assert.equal(dhakaTimeBn("garbage"), "");
});
