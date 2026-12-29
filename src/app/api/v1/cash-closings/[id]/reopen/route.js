import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { reopenSchema } from "@/lib/validators/accounts.js";
import { reopenCash } from "@/lib/accounts/service.js";

// অ্যাডমিন/ম্যানেজার (accounts.manage) কারণসহ দিন খোলে
export const POST = clinicRoute("accounts.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  const { reason } = reopenSchema.parse(await req.json());
  return json({ ok: true, closing: serializeDoc(await reopenCash(ctx, id, reason)) });
});
