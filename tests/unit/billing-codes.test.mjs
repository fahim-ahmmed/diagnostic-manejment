import test from "node:test";
import assert from "node:assert/strict";
import { CODE128_PATTERNS, code128Bars, code128Values, isCode128Encodable } from "../../src/lib/billing/barcode.js";
import { qrCodewords, qrDataCodewords, qrFormatBits, qrMatrix, qrPath, rsDivisor, rsRemainder } from "../../src/lib/billing/qr.js";

test("Code128: প্যাটার্ন সারণি সঙ্গতিপূর্ণ (১০৭টি, প্রস্থ-যোগফল ১১/১৩, অনন্য)", () => {
  assert.equal(CODE128_PATTERNS.length, 107);
  assert.equal(new Set(CODE128_PATTERNS).size, 107);
  CODE128_PATTERNS.forEach((p, i) => {
    assert.equal([...p].reduce((a, c) => a + Number(c), 0), i === 106 ? 13 : 11, `প্যাটার্ন ${i}`);
  });
});

test("Code128: স্টার্ট B, চেকসাম, স্টপ", () => {
  // "A" = মান ৩৩; চেকসাম = (104 + 33×1) % 103 = 34
  assert.deepEqual(code128Values("A"), [104, 33, 34, 106]);
  const b = code128Bars("A");
  assert.equal(b.widths.length % 2, 1); // বার দিয়ে শুরু ও শেষ (স্টপে ৭ খণ্ড)
  assert.equal(b.modules, 11 * 3 + 13);
  assert.equal(code128Bars("FDC-2026-000123").modules, 11 * (1 + 15 + 1) + 13);
});

test("Code128: যা এনকোড করা যায় না তা null", () => {
  for (const bad of ["", "ফাদিম", "a\nb", "x".repeat(41), null, undefined]) assert.equal(isCode128Encodable(bad), false);
  assert.equal(code128Bars("ফাদিম"), null);
});

test("QR: Reed–Solomon ISO উদাহরণ ভেক্টর (HELLO WORLD, 1-Q)", () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236];
  assert.deepEqual(rsRemainder(data, rsDivisor(13)), [168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16]);
});

test("QR: ফরম্যাট বিট (L, মাস্ক ০) = 0x77C4", () => {
  assert.equal(qrFormatBits(0), 0x77c4);
});

test("QR: ডেটা কোডওয়ার্ড (বাইট মোড, প্যাডিং ইসি/১১)", () => {
  const { version, dataCodewords } = qrDataCodewords("A");
  assert.equal(version, 1);
  assert.equal(dataCodewords.length, 19);
  assert.deepEqual(dataCodewords.slice(0, 3), [0x40, 0x14, 0x10]); // 0100|00000001|01000001|0000
  assert.deepEqual(dataCodewords.slice(3, 6), [0xec, 0x11, 0xec]);
  assert.equal(qrDataCodewords("x".repeat(135)), null);
  assert.equal(qrDataCodewords("x".repeat(134)).version, 6);
});

// স্বাধীন ডিকোডার: ম্যাট্রিক্স থেকে ফরম্যাট ও ডেটা ফেরত পড়ে
function functionMap(size, version) {
  const f = Array.from({ length: size }, () => new Array(size).fill(false));
  const mark = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < size && y < size) f[y][x] = true; };
  mark(0, 0, 9, 9); mark(size - 8, 0, 8, 9); mark(0, size - 8, 9, 8); // ফাইন্ডার + সেপারেটর + ফরম্যাট
  mark(6, 0, 1, size); mark(0, 6, size, 1); // টাইমিং
  if (version >= 2) { const c = { 2: 18, 3: 22, 4: 26, 5: 30, 6: 34 }[version]; mark(c - 2, c - 2, 5, 5); }
  return f;
}
function decode(m) {
  const { size, modules, version } = m;
  const bits = (pts) => pts.reduce((v, [x, y], i) => v | ((modules[y][x] ? 1 : 0) << i), 0);
  const fmt1 = bits([[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]);
  const fmt2 = bits([...Array.from({ length: 8 }, (_, i) => [size - 1 - i, 8]), ...Array.from({ length: 7 }, (_, i) => [8, size - 7 + i])]);
  const fn = functionMap(size, version);
  const out = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j; const up = ((right + 1) & 2) === 0; const y = up ? size - 1 - vert : vert;
      if (!fn[y][x]) out.push(((x + y) % 2 === 0) !== modules[y][x] ? 1 : 0); // মাস্ক ০ খোলা
    }
  }
  const cw = [];
  for (let i = 0; i + 7 < out.length; i += 8) cw.push(out.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  return { fmt1, fmt2, cw };
}

for (const text of ["INV-2026-000123", "FDC-2026-000123", "ফাদিম-2026-000123", "x".repeat(40), "y".repeat(100)]) {
  test(`QR: ম্যাট্রিক্স ঘুরিয়ে পড়লে একই (${text.slice(0, 18)}…)`, () => {
    const m = qrMatrix(text);
    assert.equal(m.size, 17 + 4 * m.version);
    const enc = qrDataCodewords(text);
    const want = qrCodewords(enc.version, enc.dataCodewords);
    const got = decode(m);
    assert.equal(got.fmt1, 0x77c4, "ফরম্যাট কপি ১");
    assert.equal(got.fmt2, 0x77c4, "ফরম্যাট কপি ২");
    assert.deepEqual(got.cw.slice(0, want.length), want);
    // কোডওয়ার্ড থেকে টেক্সট ফেরত: মোড ০১০০, দৈর্ঘ্য, বাইট
    const bytes = new TextEncoder().encode(text);
    const d = enc.dataCodewords;
    assert.equal(d[0] >> 4, 0b0100);
    assert.equal(((d[0] & 15) << 4) | (d[1] >> 4), bytes.length);
    const back = bytes.map((_, i) => ((d[1 + i] & 15) << 4) | (d[2 + i] >> 4));
    assert.equal(new TextDecoder().decode(Uint8Array.from(back)), text);
  });
}

test("QR: ফাইন্ডার প্যাটার্ন ও টাইমিং, ডার্ক মডিউল, path", () => {
  const m = qrMatrix("INV-1");
  const { modules, size } = m;
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    assert.equal(modules[cy][cx], true);
    assert.equal(modules[cy][cx + 2], false);
    assert.equal(modules[cy][cx + 3], true);
  }
  for (let i = 8; i < size - 8; i++) assert.equal(modules[6][i], i % 2 === 0);
  assert.equal(modules[size - 8][8], true);
  const p = qrPath(m, 2);
  assert.equal(p.viewBox, size + 4);
  assert.ok(p.d.startsWith("M"));
  assert.equal(qrMatrix("x".repeat(200)), null);
});
