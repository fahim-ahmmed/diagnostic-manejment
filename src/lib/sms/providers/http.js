// গেটওয়ে অ্যাডাপ্টারগুলোর সাধারণ সাহায্যকারী: টাইমআউটসহ fetch (Pure নয়, তবে fetch ইনজেক্ট করা যায়)
export async function fetchText(fetchImpl, url, init = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { ...init, signal: ctrl.signal });
    const body = await res.text();
    return { status: res.status, ok: res.ok, body };
  } finally {
    clearTimeout(timer);
  }
}

/** 01XXXXXXXXX → 8801XXXXXXXXX (বেশিরভাগ বাংলাদেশি গেটওয়ের ফরম্যাট) */
export function to880(phone) {
  const p = String(phone || "").replace(/\D/g, "");
  if (p.startsWith("880")) return p;
  if (p.startsWith("0")) return `88${p}`;
  return `880${p}`;
}
