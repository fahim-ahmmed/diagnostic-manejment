import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { serializeDoc } from "@/lib/serialize.js";
import { closeCashSchema } from "@/lib/validators/accounts.js";
import { closeCash, getCashDay } from "@/lib/accounts/service.js";
import { isValidDateString, todayDhaka } from "@/lib/accounts/dates.js";

export const GET = clinicRoute("accounts.cashClose", async (req, ctx) => {
  const date = new URL(req.url).searchParams.get("date") || todayDhaka();
  if (!isValidDateString(date)) throw badRequest("invalid_date", "তারিখ ঠিক নয়");
  const day = await getCashDay(ctx.clinicId, date);
  return json({ ok: true, ...day, rows: day.rows.map((r) => ({ ...r, closing: r.closing ? serializeDoc(r.closing) : null })) });
});

export const POST = clinicRoute("accounts.cashClose", async (req, ctx) => {
  const body = closeCashSchema.parse(await req.json());
  return json({ ok: true, closing: serializeDoc(await closeCash(ctx, body)) }, 201);
});
