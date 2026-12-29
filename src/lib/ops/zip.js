// নির্ভরতাহীন স্ট্রিমিং ZIP লেখক (deflate + data descriptor)। মেমরিতে পুরো ফাইল রাখে না।
// সীমা: ZIP64 নেই, তাই প্রতি ফাইল/মোট ৪GB এবং ৬৫৫৩৫ ফাইলের নিচে (ক্লিনিক CSV এর জন্য যথেষ্ট; ছাড়ালে এরর)।
import zlib from "node:zlib";
import { once } from "node:events";

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32Update(crc, buf) {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const LIMIT = 0xffffffff;

function dosDateTime(date) {
  const d = new Date(date);
  const year = Math.max(d.getUTCFullYear(), 1980);
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const day = ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  return { time, day };
}

function safeName(name) {
  // path traversal ও অদ্ভুত অক্ষর বাদ: শুধু সাধারণ ফাইলের নাম
  return String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/\.{2,}/g, "_").replace(/^\./, "_").slice(0, 200) || "file";
}

async function* deflateStream(source) {
  const def = zlib.createDeflateRaw({ level: 6 });
  const pump = (async () => {
    try {
      for await (const chunk of source) {
        if (!def.write(chunk)) await once(def, "drain");
      }
      def.end();
    } catch (err) {
      def.destroy(err);
    }
  })();
  for await (const out of def) yield out;
  await pump;
}

function toBuf(chunk) {
  return Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, "utf8");
}

/**
 * entries: async/sync iterable of { name, chunks: AsyncIterable<string|Buffer> | Iterable }
 * ফেরত: AsyncGenerator<Buffer> (ZIP এর বাইট)। now: ফাইলের সময়চিহ্ন।
 */
export async function* zipStream(entries, { now = new Date() } = {}) {
  const central = [];
  let offset = 0;
  const { time, day } = dosDateTime(now);
  let count = 0;

  for await (const entry of entries) {
    if (++count > 65535) throw new Error("zip: too many files");
    const nameBuf = Buffer.from(safeName(entry.name), "utf8");
    const flags = 0x0008 | 0x0800; // data descriptor + UTF-8 নাম

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    // crc, sizes = 0 (descriptor এ আসবে)
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    const startOffset = offset;
    yield local;
    yield nameBuf;
    offset += local.length + nameBuf.length;

    let crc = 0;
    let rawSize = 0;
    let compSize = 0;
    async function* counted() {
      for await (const c of entry.chunks) {
        const b = toBuf(c);
        crc = crc32Update(crc, b);
        rawSize += b.length;
        yield b;
      }
    }
    for await (const out of deflateStream(counted())) {
      compSize += out.length;
      offset += out.length;
      yield out;
    }
    if (rawSize > LIMIT || compSize > LIMIT || offset > LIMIT) throw new Error("zip: size limit (no ZIP64)");

    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0);
    dd.writeUInt32LE(crc >>> 0, 4);
    dd.writeUInt32LE(compSize, 8);
    dd.writeUInt32LE(rawSize, 12);
    yield dd;
    offset += dd.length;

    central.push({ nameBuf, flags, time, day, crc: crc >>> 0, compSize, rawSize, startOffset });
  }

  const cdStart = offset;
  let cdSize = 0;
  for (const e of central) {
    const h = Buffer.alloc(46);
    h.writeUInt32LE(0x02014b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(20, 6);
    h.writeUInt16LE(e.flags, 8);
    h.writeUInt16LE(8, 10);
    h.writeUInt16LE(e.time, 12);
    h.writeUInt16LE(e.day, 14);
    h.writeUInt32LE(e.crc, 16);
    h.writeUInt32LE(e.compSize, 20);
    h.writeUInt32LE(e.rawSize, 24);
    h.writeUInt16LE(e.nameBuf.length, 28);
    h.writeUInt32LE(e.startOffset, 42);
    yield h;
    yield e.nameBuf;
    cdSize += h.length + e.nameBuf.length;
  }
  offset += cdSize;
  if (offset > LIMIT) throw new Error("zip: size limit (no ZIP64)");

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(cdStart, 16);
  yield end;
}

/** AsyncGenerator -> Web ReadableStream (Next.js Response বডির জন্য); ক্লায়েন্ট কেটে দিলে জেনারেটর বন্ধ হয় */
export function iteratorToWebStream(iterator) {
  const it = iterator[Symbol.asyncIterator] ? iterator[Symbol.asyncIterator]() : iterator;
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await it.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (err) {
        controller.error(err);
      }
    },
    async cancel() {
      await it.return?.();
    },
  });
}
