// রিপোর্টের স্বাক্ষরকারী নির্বাচন (Pure)

function codesOf(s) {
  return String(s?.testCodes || "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
}

/**
 * testCodes খালি থাকলে স্বাক্ষরকারী সব টেস্টের জন্য; নইলে শুধু মিললে।
 * orderTestCodes: এই রিপোর্টে থাকা টেস্টের কোডের তালিকা
 */
export function pickSignatories(signatories = [], orderTestCodes = []) {
  const wanted = new Set(orderTestCodes.map((c) => String(c).toUpperCase()));
  return (signatories || []).filter((s) => {
    const codes = codesOf(s);
    return codes.length === 0 || codes.some((c) => wanted.has(c));
  });
}
