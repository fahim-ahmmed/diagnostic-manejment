"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@heroui/react";

// প্রিন্ট পেজের উপরের বার; ছাপার সময় লুকায় (no-print)
export default function PrintBar({ auto = false, backHref, backLabel = "ফিরে যান", extra = null }) {
  useEffect(() => {
    if (auto) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [auto]);

  return (
    <div className="no-print mb-6 flex flex-wrap items-center gap-3">
      <Button color="primary" onPress={() => window.print()}>প্রিন্ট করুন</Button>
      <Link href={backHref} className="text-sm text-primary hover:underline">{backLabel}</Link>
      {extra}
    </div>
  );
}
