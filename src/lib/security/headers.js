// নিরাপত্তা হেডার ও CSP (Pure)। next.config.mjs থেকে ব্যবহার হয়।
// inline style অনুমোদিত (HeroUI/ফ্রেমারের স্টাইল এবং প্রিন্ট পেজের @page/inline CSS চলার জন্য)।
// inline script অনুমোদিত কারণ Next.js হাইড্রেশন স্ক্রিপ্ট ইনলাইন; nonce-ভিত্তিক CSP ভবিষ্যৎ কাজ (docs/SECURITY.md)।

export function buildCsp({ isDev = false } = {}) {
  const directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"], // লোগো/ডাক্তারের ছবি data URL হিসেবে থাকে
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(isDev ? ["ws:", "wss:"] : [])],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (!isDev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaderList({ isDev = false } = {}) {
  const list = [
    { key: "Content-Security-Policy", value: buildCsp({ isDev }) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
  if (!isDev) {
    // preload ইচ্ছা করেই নেই: একবার preload হলে সরানো কঠিন
    list.push({ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" });
  }
  return list;
}

/** next.config.mjs এর headers() এর ফলাফল */
export function nextHeadersConfig({ isDev = false } = {}) {
  return [
    { source: "/:path*", headers: securityHeaderList({ isDev }) },
    // API উত্তর ক্যাশ হবে না (রোগী/টাকার ডেটা)
    { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
  ];
}
