// ক্লিনিক ডেটা এক্সপোর্টের কলাম-নকশা (Pure)। টাকা: *_paisa (পূর্ণসংখ্যা) ও *_taka (পাঠযোগ্য)।
import { toCSV } from "../csv.js";
import { paisaToTakaString } from "../money.js";

const BOM = "\ufeff"; // Excel এ বাংলা ঠিকভাবে দেখাতে

function get(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function iso(v) {
  if (!v) return "";
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
}
const t = (path) => ({ header: path.replace(/\./g, "_"), value: (d) => get(d, path) ?? "" });
const money = (path) => [
  { header: `${path.replace(/\./g, "_")}_paisa`, value: (d) => (Number.isInteger(get(d, path)) ? get(d, path) : "") },
  { header: `${path.replace(/\./g, "_")}_taka`, value: (d) => (Number.isInteger(get(d, path)) ? paisaToTakaString(get(d, path)) : "") },
];
const date = (path) => ({ header: path.replace(/\./g, "_"), value: (d) => iso(get(d, path)) });
const id = (path) => ({ header: path.replace(/\./g, "_"), value: (d) => { const v = get(d, path); return v == null ? "" : String(v); } });
const json = (path) => ({ header: path, value: (d) => { const v = get(d, path); return v == null ? "" : JSON.stringify(v); } });

/**
 * collection: ডিফল্ট Mongoose কালেকশনের নাম (মডেলের নামের বহুবচন)। অন্য ফেজের মডেল ভিন্ন নামে থাকলে এখানেই বদলান।
 * প্রতিটা dataset এ কখনোই পাসওয়ার্ড/টোকেন/ছবি (base64) থাকে না।
 */
export const EXPORT_DATASETS = [
  {
    key: "patients", file: "patients.csv", model: "Patient",
    columns: [id("_id"), t("patientNo"), t("name"), t("age"), t("ageUnit"), t("gender"), t("phone"), t("address"), t("guardianName"), t("bloodGroup"), t("notes"), date("createdAt")],
    sort: { createdAt: 1, _id: 1 },
  },
  {
    key: "invoices", file: "invoices.csv", collection: "invoices",
    columns: [
      id("_id"), t("invoiceNo"), id("patientId"), t("patient.patientNo"), t("patient.name"), t("patient.phone"),
      ...money("subtotal"), t("discount.percent"), ...money("discount.amount"), t("discount.doctorName"), t("discount.reason"),
      t("tax.percent"), ...money("tax.amount"), ...money("total"), ...money("paid"), ...money("due"),
      t("referrer.name"), t("status"), t("createdByName"), t("note"), json("items"), date("createdAt"),
    ],
    sort: { createdAt: 1, _id: 1 },
  },
  {
    key: "payments", file: "payments.csv", collection: "payments",
    columns: [id("_id"), id("invoiceId"), t("type"), ...money("amount"), t("method"), t("txnRef"), t("note"), t("receivedByName"), t("date"), date("createdAt")],
    sort: { createdAt: 1, _id: 1 },
  },
  {
    key: "tests", file: "tests.csv", model: "Test",
    columns: [id("_id"), t("code"), t("name"), t("category"), ...money("price"), t("sampleType"), t("preparation"), t("reportTime"), t("active"), date("createdAt")],
    sort: { code: 1 },
  },
  {
    key: "doctors", file: "doctors.csv", model: "Doctor", // ছবি (photo) ইচ্ছা করেই বাদ
    columns: [id("_id"), t("name"), t("degrees"), t("specialty"), t("phone"), ...money("visitFee"), t("active"), json("schedule"), date("createdAt")],
    select: "-photo",
    sort: { sortOrder: 1, name: 1 },
  },
  {
    key: "commissions", file: "commissions.csv", collection: "commissions",
    columns: [id("_id"), id("invoiceId"), t("invoiceNo"), id("referrerId"), t("referrerName"), ...money("base"), ...money("discountDeduction"), ...money("amount"), t("status"), t("date"), date("createdAt")],
    sort: { createdAt: 1, _id: 1 },
  },
];

export const EXPORT_KEYS = EXPORT_DATASETS.map((d) => d.key);

export function csvHeader(dataset) {
  return BOM + toCSV([dataset.columns.map((c) => c.header)]);
}

export function csvRow(dataset, doc) {
  return toCSV([dataset.columns.map((c) => c.value(doc))]);
}

export function exportFileName(clinicSlug, now = new Date()) {
  const slug = String(clinicSlug || "clinic").replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "clinic";
  return `${slug}-export-${now.toISOString().slice(0, 10)}.zip`;
}

export const EXPORT_README = [
  "এই ZIP এ ক্লিনিকের ডেটার CSV কপি আছে (UTF-8, Excel এ খুললে বাংলা ঠিক দেখাবে)।",
  "টাকার ঘর: *_paisa = পয়সায় পূর্ণসংখ্যা (হিসাবের জন্য নির্ভরযোগ্য), *_taka = পাঠযোগ্য টাকা।",
  "এক্সপোর্টে পাসওয়ার্ড, লগইন তথ্য ও ছবি নেই। ফাইলটা সংবেদনশীল, নিরাপদ জায়গায় রাখুন।",
  "যে মডিউল চালু নেই তার CSV তে শুধু হেডার থাকবে।",
  "",
].join("\r\n");
