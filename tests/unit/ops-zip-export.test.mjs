import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { zipStream, crc32Update, iteratorToWebStream } from "../../src/lib/ops/zip.js";
import { EXPORT_DATASETS, csvHeader, csvRow, exportFileName } from "../../src/lib/ops/export-spec.js";
import { parseCSV } from "../../src/lib/csv.js";

async function collect(gen) {
  const parts = [];
  for await (const c of gen) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
}

/** ছোট ZIP রিডার (সেন্ট্রাল ডিরেক্টরি ধরে): নাম -> { data, crcOk } */
export function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd >= 0, "EOCD পাওয়া যায়নি");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString("utf8");
    assert.equal(buf.readUInt32LE(off), 0x04034b50);
    const lnlen = buf.readUInt16LE(off + 26);
    const lxlen = buf.readUInt16LE(off + 28);
    const start = off + 30 + lnlen + lxlen;
    const data = zlib.inflateRawSync(buf.subarray(start, start + csize));
    out[name] = { data, crcOk: crc32Update(0, data) === crc, sizeOk: data.length === usize };
    p += 46 + nlen;
  }
  return out;
}

async function* chunksOf(...parts) { for (const p of parts) yield p; }

test("crc32 পরিচিত মান", () => {
  assert.equal(crc32Update(0, Buffer.from("123456789")), 0xcbf43926);
  assert.equal(crc32Update(0, Buffer.alloc(0)), 0);
});

test("zip: একাধিক ফাইল, বাংলা নাম/কনটেন্ট, CRC ঠিক", async () => {
  const big = "অ,আ,ই\r\n".repeat(50000);
  const entries = (async function* () {
    yield { name: "a.csv", chunks: chunksOf("x,y\r\n", "1,2\r\n") };
    yield { name: "রোগী.csv", chunks: chunksOf(big) };
    yield { name: "empty.csv", chunks: chunksOf() };
  })();
  const buf = await collect(zipStream(entries, { now: new Date("2026-12-06T00:00:00Z") }));
  const z = readZip(buf);
  assert.deepEqual(Object.keys(z), ["a.csv", "রোগী.csv", "empty.csv"]);
  assert.equal(z["a.csv"].data.toString(), "x,y\r\n1,2\r\n");
  assert.equal(z["রোগী.csv"].data.toString(), big);
  assert.equal(z["empty.csv"].data.length, 0);
  assert.ok(Object.values(z).every((e) => e.crcOk && e.sizeOk));
  assert.ok(buf.length < big.length, "সংকুচিত হয়েছে");
});

test("zip: ফাইলের নামে পাথ ট্র্যাভার্সাল বাদ", async () => {
  const buf = await collect(zipStream([{ name: "../../etc/passwd", chunks: chunksOf("x") }]));
  const names = Object.keys(readZip(buf));
  assert.equal(names.length, 1);
  assert.ok(!names[0].includes("/") && !names[0].includes(".."));
});

test("zip: সোর্স এরর হলে পুরো স্ট্রিম এরর (আধা-ভালো ফাইল নয়)", async () => {
  async function* bad() { yield "ok"; throw new Error("boom"); }
  await assert.rejects(() => collect(zipStream([{ name: "x.csv", chunks: bad() }])), /boom/);
});

test("iteratorToWebStream", async () => {
  async function* g() { yield Buffer.from("ab"); yield Buffer.from("cd"); }
  const reader = iteratorToWebStream(g()).getReader();
  const got = [];
  for (;;) { const { value, done } = await reader.read(); if (done) break; got.push(Buffer.from(value).toString()); }
  assert.deepEqual(got, ["ab", "cd"]);
});

test("export-spec: ইনভয়েস সারি, টাকা দুই রূপে, বাংলা ও কমা সহ", () => {
  const ds = EXPORT_DATASETS.find((d) => d.key === "invoices");
  const header = parseCSV(csvHeader(ds))[0];
  const row = parseCSV(csvRow(ds, {
    _id: "id1", invoiceNo: "FDC-2026-000123", patientId: "p1",
    patient: { patientNo: "P-000001", name: "রহিম, উদ্দিন", phone: "01712345678" },
    subtotal: 150000, discount: { percent: 10, amount: 15000, doctorName: "ডা. করিম" },
    tax: { percent: 0, amount: 0 }, total: 135000, paid: 100000, due: 35000,
    items: [{ name: "CBC", qty: 1 }], status: "active", createdAt: new Date("2026-12-06T00:00:00Z"),
  }))[0];
  assert.equal(header.length, row.length);
  const get = (h) => row[header.indexOf(h)];
  assert.equal(get("invoiceNo"), "FDC-2026-000123");
  assert.equal(get("total_paisa"), "135000");
  assert.equal(get("total_taka"), "1350"); // paisaToTakaString: পূর্ণ টাকায় দশমিক নেই
  assert.equal(get("patient_name"), "রহিম, উদ্দিন");
  assert.equal(get("due_paisa"), "35000");
  assert.match(get("items"), /CBC/);
  assert.equal(get("createdAt"), "2026-12-06T00:00:00.000Z");
});

test("export-spec: ঘর ফাঁকা থাকলে ভাঙে না; ফর্মুলা ইনজেকশন আটকানো", () => {
  const ds = EXPORT_DATASETS.find((d) => d.key === "patients");
  const header = parseCSV(csvHeader(ds))[0];
  const row = parseCSV(csvRow(ds, { _id: "x", name: "=HYPERLINK(\"http://evil\")", patientNo: "P-1" }))[0];
  assert.equal(row.length, header.length);
  assert.ok(row[header.indexOf("name")].startsWith("'="));
});

test("export-spec: কোনো dataset এ সংবেদনশীল ফিল্ড নেই", () => {
  const all = EXPORT_DATASETS.flatMap((d) => d.columns.map((c) => c.header.toLowerCase()));
  for (const bad of ["password", "token", "secret", "photo", "logo"]) {
    assert.ok(!all.some((h) => h.includes(bad)), bad);
  }
  assert.equal(EXPORT_DATASETS.find((d) => d.key === "doctors").select, "-photo");
});

test("ফাইলের নাম", () => {
  assert.equal(exportFileName("fahim", new Date("2026-12-06T00:00:00Z")), "fahim-export-2026-12-06.zip");
  assert.equal(exportFileName("../x y"), `xy-export-${new Date().toISOString().slice(0, 10)}.zip`);
});
