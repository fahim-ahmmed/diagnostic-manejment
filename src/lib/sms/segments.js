// SMS সেগমেন্ট গণনা (Pure)। GSM-7 হলে ১৬০/১৫৩, ইউনিকোড (বাংলা সহ) হলে ৭০/৬৭ অক্ষর প্রতি সেগমেন্ট।
// একাধিক সেগমেন্টে জোড়া লাগানোর হেডারের জন্য প্রতি সেগমেন্টে ৭ বাইট (GSM) / ৩ অক্ষর (UCS-2) কমে যায়।

// GSM 03.38 বেসিক ক্যারেক্টার সেট (এক ইউনিট)
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
// এক্সটেনশন সেট (প্রতিটা দুই ইউনিট)
const GSM_EXT = "\f^{}\\[~]|€";

const BASIC_SET = new Set(GSM_BASIC);
const EXT_SET = new Set(GSM_EXT);

export const LIMITS = {
  GSM: { single: 160, multi: 153 },
  UNICODE: { single: 70, multi: 67 },
};

/** সব অক্ষর GSM-7 (বেসিক + এক্সটেনশন) এর মধ্যে কিনা */
export function isGsm7(text) {
  for (const ch of String(text ?? "")) {
    if (!BASIC_SET.has(ch) && !EXT_SET.has(ch)) return false;
  }
  return true;
}

/**
 * countSmsSegments("...") → { encoding: 'GSM'|'UNICODE', length, segments, perSegment, remaining }
 * length: GSM এ এক্সটেনশন অক্ষর ২ ইউনিট; ইউনিকোডে UTF-16 ইউনিট (ইমোজি = ২)।
 * খালি টেক্সটে segments = 0।
 */
export function countSmsSegments(text) {
  const s = String(text ?? "");
  if (s === "") return { encoding: "GSM", length: 0, segments: 0, perSegment: LIMITS.GSM.single, remaining: LIMITS.GSM.single };

  const gsm = isGsm7(s);
  const encoding = gsm ? "GSM" : "UNICODE";
  let length = 0;
  if (gsm) {
    for (const ch of s) length += EXT_SET.has(ch) ? 2 : 1;
  } else {
    length = s.length; // JS string length = UTF-16 ইউনিট = UCS-2 ইউনিট
  }

  const { single, multi } = LIMITS[encoding];
  if (length <= single) return { encoding, length, segments: 1, perSegment: single, remaining: single - length };
  const segments = Math.ceil(length / multi);
  return { encoding, length, segments, perSegment: multi, remaining: segments * multi - length };
}
