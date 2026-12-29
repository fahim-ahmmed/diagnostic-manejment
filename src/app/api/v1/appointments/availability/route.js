import { json } from "@/lib/api.js";
import { badRequest } from "@/lib/errors.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { getAvailability } from "@/lib/opd/service.js";
import { isValidDateString } from "@/lib/catalog/schedule.js";

export const GET = clinicRoute("opd.view", async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const doctorId = sp.get("doctorId") || "";
  const date = sp.get("date") || "";
  assertObjectId(doctorId, "doctor_not_found");
  if (!isValidDateString(date)) throw badRequest("invalid_date", "তারিখ ঠিক নয়");
  return json({ ok: true, ...(await getAvailability(ctx, doctorId, date)) });
});
