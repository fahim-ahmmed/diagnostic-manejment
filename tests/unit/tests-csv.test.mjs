import test from "node:test";
import assert from "node:assert/strict";
import { parseTestsCsv, testsToCsv, TEMPLATE_CSV, MAX_IMPORT_ROWS } from "../../src/lib/catalog/tests-csv.js";

const H = "code,name,category,price,sampleType,preparation,reportTime,active\n";

test("টেমপ্লেট নিজেই বৈধ", () => {
  const r = parseTestsCsv(TEMPLATE_CSV);
  assert.equal(r.errors.length, 0);
  assert.equal(r.rows.length, 3);
  assert.equal(r.rows[0].price, 45000);
  assert.equal(r.rows[2].category, "Radiology");
});

test("কোড বড় হাতের হয়, ক্যাটাগরি ফাঁকা হলে ডিফল্ট", () => {
  const r = parseTestsCsv(H + "cbc,CBC,,450,,,,\n");
  assert.equal(r.rows[0].code, "CBC");
  assert.equal(r.rows[0].category, "অন্যান্য");
  assert.equal(r.rows[0].active, true);
});

test("দাম ফাঁকা = ০, বাংলা দাম ও কমাসহ quoted দাম চলে", () => {
  const r = parseTestsCsv(H + 'A1,Test A,X,,,,,\nA2,Test B,X,"১,২৫০.৫০",,,,\n');
  assert.equal(r.errors.length, 0);
  assert.equal(r.rows[0].price, 0);
  assert.equal(r.rows[1].price, 125050);
});

test("অবৈধ সারি আলাদা হয়, বৈধগুলো থাকে", () => {
  const csv = H + [
    "OK1,Good,Cat,100,,,,yes",
    ",NoCode,Cat,100,,,,",
    "BAD CODE,Name,Cat,100,,,,",
    "NONAME,,Cat,100,,,,",
    "BADPRICE,Name,Cat,abc,,,,",
    "OK1,Dup,Cat,100,,,,",
    "ACT,Name,Cat,100,,,,maybe",
    "OK2,Fine,Cat,50.5,,,,no",
  ].join("\n");
  const r = parseTestsCsv(csv);
  assert.deepEqual(r.rows.map((x) => x.code), ["OK1", "OK2"]);
  assert.equal(r.rows[1].active, false);
  assert.equal(r.rows[1].price, 5050);
  assert.equal(r.errors.length, 6);
  assert.equal(r.errors[0].row, 3); // হেডার = ১
  assert.equal(r.total, 8);
});

test("বাংলা হেডার চলে", () => {
  const csv = "কোড,নাম,ক্যাটাগরি,দাম\nX1,রক্ত পরীক্ষা,প্যাথলজি,300\n";
  const r = parseTestsCsv(csv);
  assert.equal(r.errors.length, 0);
  assert.equal(r.rows[0].name, "রক্ত পরীক্ষা");
  assert.equal(r.rows[0].price, 30000);
});

test("আবশ্যক হেডার না থাকলে পরিষ্কার বার্তা", () => {
  const r = parseTestsCsv("a,b\n1,2\n");
  assert.equal(r.rows.length, 0);
  assert.match(r.errors[0].message, /code/);
});

test("ফাঁকা ফাইল", () => {
  assert.equal(parseTestsCsv("").errors.length, 1);
});

test("সারি সীমা", () => {
  const lines = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `C${i},T${i},X,1,,,,`);
  const r = parseTestsCsv(H + lines.join("\n"));
  assert.equal(r.rows.length, 0);
  assert.match(r.errors[0].message, /সর্বোচ্চ/);
});

test("এক্সপোর্ট → ইমপোর্ট roundtrip", () => {
  const tests = [
    { code: "A", name: "Alpha, Beta", category: "Cat", price: 12050, sampleType: "Blood", preparation: "", reportTime: "1d", active: true },
    { code: "B", name: "Bravo", category: "Cat", price: 0, active: false },
  ];
  const back = parseTestsCsv(testsToCsv(tests));
  assert.equal(back.errors.length, 0);
  assert.equal(back.rows[0].name, "Alpha, Beta");
  assert.equal(back.rows[0].price, 12050);
  assert.equal(back.rows[1].active, false);
});
