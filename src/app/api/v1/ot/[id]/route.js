import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { getOtBooking, updateOtBooking } from "@/lib/inpatient/ot-service.js";
import { updateOtBookingSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute(
  { requiredModules: ["inpatient", "ot"], permission: "ot.view" },
  async (_req, ctx, { params }) => {
    const { id } = await params;
    const booking = await getOtBooking(ctx.clinicId, id);
    return json({ ok: true, booking });
  }
);

export const PATCH = inpatientRoute(
  { requiredModules: ["inpatient", "ot"], permission: "ot.manage" },
  async (req, ctx, { params }) => {
    const { id } = await params;
    const data = updateOtBookingSchema.parse(await req.json());
    const booking = await updateOtBooking(ctx, id, data);
    return json({ ok: true, booking });
  }
);
