import { z } from "zod";
import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { rebuildOrdersForInvoice } from "@/lib/lab/service.js";

const schema = z.object({ invoiceId: z.string().regex(/^[a-f0-9]{24}$/i, "ইনভয়েস ID ঠিক নয়") });

// ইনভয়েস থেকে বাদ পড়া ল্যাব অর্ডার আবার তৈরি (ইডেমপোটেন্ট)
export const POST = clinicRoute("lab.approve", async (req, ctx) => {
  const { invoiceId } = schema.parse(await req.json());
  return json({ ok: true, ...(await rebuildOrdersForInvoice(ctx, invoiceId)) });
});
