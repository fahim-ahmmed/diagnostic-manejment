// টেস্ট টেমপ্লেটের প্যারামিটার যাচাই (Pure): ত্রুটির বার্তার তালিকা ফেরত দেয়
const KEY_RE = /^[a-z][a-z0-9_]{0,30}$/;
export const PARAM_TYPES = ["number", "text", "select"];

function num(v) {
  return v === null || v === undefined || v === "" ? null : Number(v);
}

export function validateParameters(parameters) {
  const errors = [];
  if (!Array.isArray(parameters) || parameters.length === 0) return ["অন্তত একটা প্যারামিটার দিন"];
  if (parameters.length > 60) return ["প্যারামিটার ৬০টির বেশি হতে পারবে না"];

  const keys = new Set();
  parameters.forEach((p, i) => {
    const label = `${i + 1} নং প্যারামিটার`;
    if (!p?.name || !String(p.name).trim()) errors.push(`${label}: নাম দিন`);
    if (!KEY_RE.test(p?.key || "")) errors.push(`${label}: key ইংরেজি ছোট হাতের অক্ষর/সংখ্যা/_ (যেমন hb)`);
    else if (keys.has(p.key)) errors.push(`${label}: key "${p.key}" দুবার আছে`);
    else keys.add(p.key);
    if (!PARAM_TYPES.includes(p?.type)) errors.push(`${label}: ধরন ঠিক নয়`);

    if (p?.type === "select") {
      const opts = (p.options || []).map((o) => String(o).trim()).filter(Boolean);
      if (opts.length < 2) errors.push(`${label}: তালিকার অন্তত ২টা অপশন দিন`);
      if (new Set(opts).size !== opts.length) errors.push(`${label}: অপশন দুবার আছে`);
    }

    if (p?.type === "number") {
      const cl = num(p.criticalLow);
      const ch = num(p.criticalHigh);
      if ((cl !== null && Number.isNaN(cl)) || (ch !== null && Number.isNaN(ch))) errors.push(`${label}: ক্রিটিক্যাল মান সংখ্যা হতে হবে`);
      for (const [j, r] of (p.refRanges || []).entries()) {
        const rl = `${label}, রেঞ্জ ${j + 1}`;
        const low = num(r.low);
        const high = num(r.high);
        const minA = num(r.minAgeYears);
        const maxA = num(r.maxAgeYears);
        if ([low, high, minA, maxA].some((x) => x !== null && Number.isNaN(x))) errors.push(`${rl}: সংখ্যা ঠিক নয়`);
        else {
          if (low !== null && high !== null && low > high) errors.push(`${rl}: সর্বনিম্ন মান সর্বোচ্চের চেয়ে বেশি`);
          if (minA !== null && maxA !== null && minA >= maxA) errors.push(`${rl}: বয়সের শুরু শেষের আগে হতে হবে`);
          if (low === null && high === null && !r.text) errors.push(`${rl}: মান বা লেখা দিন`);
          if (cl !== null && low !== null && cl > low) errors.push(`${rl}: ক্রিটিক্যাল নিম্ন মান স্বাভাবিক নিম্ন মানের নিচে হতে হবে`);
          if (ch !== null && high !== null && ch < high) errors.push(`${rl}: ক্রিটিক্যাল উচ্চ মান স্বাভাবিক উচ্চ মানের ওপরে হতে হবে`);
        }
        if (r.gender && !["any", "male", "female"].includes(r.gender)) errors.push(`${rl}: লিঙ্গ ঠিক নয়`);
      }
    }
  });
  return errors;
}
