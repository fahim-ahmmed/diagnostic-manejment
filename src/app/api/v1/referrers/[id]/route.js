import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { referrerUpdateSchema } from "@/lib/validators/referral.js";
import { deleteReferrer, getReferrer, updateReferrer } from "@/lib/referral/service.js";

export const GET = clinicRoute("referral.view", async (_req, ctx, { params }) => {
  const { id } = await params;
  return json({ ok: true, referrer: serializeDoc(await getReferrer(ctx.clinicId, id)) });
});

export const PATCH = clinicRoute("referral.manage", async (req, ctx, { params }) => {
  const { id } = await params;
  const body = referrerUpdateSchema.parse(await req.json());
  return json({ ok: true, referrer: serializeDoc(await updateReferrer(ctx, id, body)) });
});

export const DELETE = clinicRoute("referral.manage", async (_req, ctx, { params }) => {
  const { id } = await params;
  return json(await deleteReferrer(ctx, id));
});
