// টেস্ট ক্যাটালগের CSV ইমপোর্ট/এক্সপোর্ট (Pure; ক্লিনিক ও মাস্টার দুই জায়গায় একই পার্সার)
import { parseCSV, toCSV } from "../csv.js";
import { paisaToTakaString, takaToPaisa } from "../money.js";

export const TEST_CSV_HEADERS = [
  "code", "name", "category", "price", "sampleType", "preparation", "reportTime", "active",
];

const HEADER_ALIASES = {
  code: ["code", "test code", "কোড"],
  name: ["name", "test name", "test", "নাম", "টেস্টের নাম"],
  category: ["category", "ক্যাটাগরি", "বিভাগ"],
  price: ["price", "দাম", "মূল্য", "fee"],
  sampleType: ["sampletype", "sample type", "sample", "নমুনা"],
  preparation: ["preparation", "প্রস্তুতি"],
  reportTime: ["reporttime", "report time", "delivery", "রিপোর্ট সময়", "রিপোর্ট"],
  active: ["active", "status", "সক্রিয়"],
};

export const MAX_IMPORT_ROWS = 3000;
export const DEFAULT_CATEGORY = "অন্যান্য";
const CODE_RE = /^[A-Z0-9][A-Z0-9._-]{0,19}$/;

const YES = new Set(["", "yes", "y", "true", "1", "active", "হ্যাঁ", "হ্যা", "সক্রিয়"]);
const NO = new Set(["no", "n", "false", "0", "inactive", "না", "নিষ্ক্রিয়"]);

export function normalizeCode(code) {
  return String(code ?? "").trim().toUpperCase();
}

function headerIndex(headerRow) {
  const map = {};
  headerRow.forEach((h, i) => {
    const key = String(h).trim().toLowerCase();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(key) && map[field] === undefined) map[field] = i;
    }
  });
  return map;
}

/**
 * CSV টেক্সট → { rows, errors, total }
 * rows: বৈধ সারি { code, name, category, price(পয়সা), sampleType, preparation, reportTime, active }
 * errors: [{ row (ফাইলের সারি নং, হেডার = ১), message }]
 */
export function parseTestsCsv(text) {
  const records = parseCSV(text);
  if (records.length === 0) {
    return { rows: [], errors: [{ row: 0, message: "ফাইল ফাঁকা" }], total: 0 };
  }

  const idx = headerIndex(records[0]);
  const missing = ["code", "name", "price"].filter((f) => idx[f] === undefined);
  if (missing.length) {
    return {
      rows: [],
      errors: [{ row: 1, message: `হেডার নেই: ${missing.join(", ")} (টেমপ্লেট দেখুন)` }],
      total: 0,
    };
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length > MAX_IMPORT_ROWS) {
    return {
      rows: [],
      errors: [{ row: 0, message: `একসাথে সর্বোচ্চ ${MAX_IMPORT_ROWS}টি সারি ইমপোর্ট করা যায়` }],
      total: dataRecords.length,
    };
  }

  const get = (rec, field) => (idx[field] === undefined ? "" : String(rec[idx[field]] ?? "").trim());
  const rows = [];
  const errors = [];
  const seen = new Set();

  dataRecords.forEach((rec, i) => {
    const rowNo = i + 2;
    const code = normalizeCode(get(rec, "code"));
    const name = get(rec, "name");
    const priceRaw = get(rec, "price");
    const activeRaw = get(rec, "active").toLowerCase();

    if (!code) return errors.push({ row: rowNo, message: "কোড নেই" });
    if (!CODE_RE.test(code)) {
      return errors.push({ row: rowNo, message: `কোড "${code}" সঠিক নয় (ইংরেজি অক্ষর/সংখ্যা/. _ - , সর্বোচ্চ ২০)` });
    }
    if (seen.has(code)) return errors.push({ row: rowNo, message: `কোড "${code}" ফাইলে আগেও আছে` });
    if (!name) return errors.push({ row: rowNo, message: "টেস্টের নাম নেই" });
    if (name.length > 150) return errors.push({ row: rowNo, message: "নাম ১৫০ অক্ষরের বেশি" });

    const price = priceRaw === "" ? 0 : takaToPaisa(priceRaw);
    if (price === null) return errors.push({ row: rowNo, message: `দাম "${priceRaw}" সঠিক নয়` });

    let active;
    if (YES.has(activeRaw)) active = true;
    else if (NO.has(activeRaw)) active = false;
    else return errors.push({ row: rowNo, message: `সক্রিয় কলামে "${activeRaw}" বোঝা যায়নি (yes/no)` });

    seen.add(code);
    rows.push({
      code,
      name,
      category: get(rec, "category") || DEFAULT_CATEGORY,
      price,
      sampleType: get(rec, "sampleType"),
      preparation: get(rec, "preparation"),
      reportTime: get(rec, "reportTime"),
      active,
    });
  });

  return { rows, errors, total: dataRecords.length };
}

/** টেস্ট ডকুমেন্ট তালিকা → CSV টেক্সট (দাম টাকায়) */
export function testsToCsv(tests) {
  const rows = [TEST_CSV_HEADERS];
  for (const t of tests) {
    rows.push([
      t.code,
      t.name,
      t.category || "",
      paisaToTakaString(t.price ?? t.suggestedPrice ?? 0),
      t.sampleType || "",
      t.preparation || "",
      t.reportTime || "",
      t.active === false ? "no" : "yes",
    ]);
  }
  return toCSV(rows);
}

export const TEMPLATE_CSV = toCSV([
  TEST_CSV_HEADERS,
  ["CBC", "Complete Blood Count", "Pathology", "450", "Blood", "", "২৪ ঘণ্টা", "yes"],
  ["FBS", "Fasting Blood Sugar", "Pathology", "150", "Blood", "৮-১২ ঘণ্টা খালি পেটে", "২ ঘণ্টা", "yes"],
  ["USG-WA", "USG Whole Abdomen", "Radiology", "1200", "", "প্রচুর পানি পান করে আসুন", "একই দিন", "yes"],
]);
