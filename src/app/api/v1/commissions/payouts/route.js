import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { payoutSchema } from "@/lib/validators/referral.js";
import { createPayout, listPayouts } from "@/lib/referral/service.js";

export const GET = clinicRoute("referral.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const referrerId = /^[a-f0-9]{24}$/i.test(sp.get("referrerId") || "") ? sp.get("referrerId") : undefined;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const { items, total, pages } = await listPayouts(ctx.clinicId, { referrerId, page });
  return json({ ok: true, payouts: items.map(serializeDoc), total, pages });
});

export const POST = clinicRoute("referral.pay", async (req, ctx) => {
  const body = payoutSchema.parse(await req.json());
  const payout = await createPayout(ctx, body);
  return json({ ok: true, payout: serializeDoc(payout) }, 201);
});
