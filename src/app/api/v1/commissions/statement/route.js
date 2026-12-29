import { z } from "zod";
import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { loadStatement } from "@/lib/referral/service.js";
import { normalizeRange, monthRange, todayDhaka } from "@/lib/accounts/dates.js";

const q = z.object({ referrerId: z.string().regex(/^[a-f0-9]{24}$/i, "রেফারার বাছুন") });

export const GET = clinicRoute("referral.view", async (req, ctx) => {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { referrerId } = q.parse(sp);
  const def = monthRange(todayDhaka().slice(0, 7));
  const r = normalizeRange({ from: sp.from, to: sp.to }, { defaultFrom: def.from, defaultTo: def.to, maxDays: 800 });
  if (!r.ok) throw badRequest("invalid_range", r.message);
  return json({ ok: true, statement: await loadStatement(ctx.clinicId, { referrerId, from: r.from, to: r.to }) });
});
