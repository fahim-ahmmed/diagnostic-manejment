"use client";
import { useState } from "react";

export default function ImageField({ label, value, onChange, maxKB = 200, hint }) {
  const [error, setError] = useState("");

  function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError("শুধু PNG, JPG বা WebP ছবি দিন");
      return;
    }
    if (file.size > maxKB * 1024) {
      setError(`ছবি ${maxKB}KB এর নিচে হতে হবে (এটা ${Math.round(file.size / 1024)}KB)`);
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      <span className="font-medium">{label}</span>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="h-20 w-20 rounded-medium border border-default-200 bg-white object-contain" />
      ) : null}
      <div className="flex items-center gap-3">
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onFile} className="text-sm" />
        {value ? (
          <button type="button" className="text-danger" onClick={() => onChange("")}>
            মুছুন
          </button>
        ) : null}
      </div>
      {hint ? <span className="text-xs text-default-500">{hint}</span> : null}
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </div>
  );
}
