// টেমপ্লেট এডিটরের লাইভ প্রিভিউয়ের ডামি ডেটা (Pure)
export const SAMPLE_INVOICE = {
  invoiceNo: "INV-2026-000123",
  invoiceSeq: 123,
  date: "2026-12-06",
  createdAt: "2026-12-06T08:30:00.000Z",
  status: "active",
  patient: { patientNo: "P-000045", name: "রহিম উদ্দিন", age: 42, ageUnit: "year", gender: "male", phone: "01712345678" },
  items: [
    { type: "visit", name: "ডাক্তার ভিজিট", doctorName: "ডাঃ সালমা খাতুন", qty: 1, unitPrice: 80000, amount: 80000, tests: [] },
    { type: "test", name: "CBC", code: "CBC", qty: 1, unitPrice: 45000, amount: 45000, tests: [] },
    { type: "package", name: "ডায়াবেটিস চেকআপ প্যাকেজ", qty: 1, unitPrice: 150000, amount: 150000, tests: [{ name: "FBS" }, { name: "HbA1c" }, { name: "Creatinine" }] },
  ],
  subtotal: 275000,
  discount: { percent: 10, amount: 27500, doctorName: "ডাঃ সালমা খাতুন", approvedByName: "" },
  tax: { percent: 0, amount: 0 },
  total: 247500,
  paid: 200000,
  due: 47500,
  referrer: { name: "করিম এজেন্ট", type: "agent" },
  createdByName: "রিনা বেগম",
};

export const SAMPLE_PAYMENTS = [
  { type: "payment", method: "cash", amount: 150000 },
  { type: "payment", method: "bkash", amount: 50000 },
];
