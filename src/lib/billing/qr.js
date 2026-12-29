// ছোট QR এনকোডার (Pure): বাইট মোড, ত্রুটি সংশোধন L, ভার্সন ১–৬ (সর্বোচ্চ ১৩৪ বাইট), মাস্ক ০।
// ইনভয়েস নম্বরের মতো ছোট লেখার জন্য। বাইরের লাইব্রেরি ছাড়া।

const VERSIONS = [
  // [ভার্সন, মোট ডেটা কোডওয়ার্ড, ব্লক সংখ্যা, প্রতি ব্লকে ECC কোডওয়ার্ড]
  [1, 19, 1, 7],
  [2, 34, 1, 10],
  [3, 55, 1, 15],
  [4, 80, 1, 20],
  [5, 108, 1, 26],
  [6, 136, 2, 18],
];
const ALIGN = { 1: null, 2: 18, 3: 22, 4: 26, 5: 30, 6: 34 };
export const QR_MAX_BYTES = 134;

function gfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

export function rsDivisor(degree) {
  const result = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

export function rsRemainder(data, divisor) {
  const result = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift();
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] ^= gfMul(coef, factor);
    });
  }
  return result;
}

function utf8Bytes(text) {
  return [...new TextEncoder().encode(String(text))];
}

/** ডেটা কোডওয়ার্ড (বাইট মোড) → { version, dataCodewords } বা null (খুব বড়) */
export function qrDataCodewords(text) {
  const bytes = utf8Bytes(text);
  const info = VERSIONS.find(([, cap]) => 4 + 8 + 8 * bytes.length <= cap * 8);
  if (!info) return null;
  const [version, capacity] = info;
  const bits = [];
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach((b) => push(b, 8));
  const maxBits = capacity * 8;
  push(0, Math.min(4, maxBits - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);
  return { version, dataCodewords: data };
}

/** ডেটা + ECC ব্লক ইন্টারলিভ করে চূড়ান্ত কোডওয়ার্ড তালিকা */
export function qrCodewords(version, dataCodewords) {
  const [, capacity, blocks, eccLen] = VERSIONS[version - 1];
  const per = capacity / blocks;
  const divisor = rsDivisor(eccLen);
  const dataBlocks = [];
  const eccBlocks = [];
  for (let b = 0; b < blocks; b++) {
    const d = dataCodewords.slice(b * per, (b + 1) * per);
    dataBlocks.push(d);
    eccBlocks.push(rsRemainder(d, divisor));
  }
  const out = [];
  for (let i = 0; i < per; i++) for (const d of dataBlocks) out.push(d[i]);
  for (let i = 0; i < eccLen; i++) for (const e of eccBlocks) out.push(e[i]);
  return out;
}

/** ফরম্যাট বিট (১৫টি): ECC L = 01, মাস্ক ০ → 0x77C4 */
export function qrFormatBits(mask = 0) {
  const data = (0b01 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** ফল: { version, size, modules:boolean[][] (modules[y][x]) } বা null */
export function qrMatrix(text) {
  const enc = qrDataCodewords(text);
  if (!enc) return null;
  const { version } = enc;
  const codewords = qrCodewords(version, enc.dataCodewords);
  const size = 17 + 4 * version;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFn = (x, y, dark) => {
    modules[y][x] = dark;
    fn[y][x] = true;
  };

  for (let i = 0; i < size; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  if (ALIGN[version]) {
    const c = ALIGN[version];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }

  const bits = qrFormatBits(0);
  const bit = (i) => ((bits >>> i) & 1) !== 0;
  for (let i = 0; i <= 5; i++) setFn(8, i, bit(i));
  setFn(8, 7, bit(6));
  setFn(8, 8, bit(7));
  setFn(7, 8, bit(8));
  for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(i));
  setFn(8, size - 8, true);

  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fn[y][x] && k < codewords.length * 8) {
          modules[y][x] = ((codewords[k >>> 3] >>> (7 - (k & 7))) & 1) !== 0;
          k++;
        }
      }
    }
  }
  // মাস্ক ০
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && (x + y) % 2 === 0) modules[y][x] = !modules[y][x];

  return { version, size, modules };
}

/** SVG path (প্রতি কালো মডিউল ১×১ বর্গ), চারপাশে quiet zone */
export function qrPath(matrix, quiet = 4) {
  const parts = [];
  for (let y = 0; y < matrix.size; y++) {
    for (let x = 0; x < matrix.size; x++) {
      if (matrix.modules[y][x]) parts.push(`M${x + quiet} ${y + quiet}h1v1h-1z`);
    }
  }
  return { d: parts.join(""), viewBox: matrix.size + quiet * 2 };
}
