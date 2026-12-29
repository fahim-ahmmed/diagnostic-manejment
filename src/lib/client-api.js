// ব্রাউজার থেকে API কল: সবসময় { ok, data, error } ফেরত দেয় (exception ছোঁড়ে না)

export function errorText(data) {
  if (data?.issues?.length) {
    return data.issues.map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)).join(" | ");
  }
  return data?.message || "কিছু একটা ভুল হয়েছে";
}

export async function apiFetch(url, { method = "GET", body } = {}) {
  try {
    const hasBody = body !== undefined;
    const res = await fetch(url, {
      method,
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, data, error: errorText(data) };
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, error: "নেটওয়ার্কে সমস্যা, আবার চেষ্টা করুন" };
  }
}
