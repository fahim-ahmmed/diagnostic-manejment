import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { createOtBooking, listOtBookings } from "@/lib/inpatient/ot-service.js";
import { createOtBookingSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute(
  { requiredModules: ["inpatient", "ot"], permission: "ot.view" },
  async (req, ctx) => {
    const sp = req.nextUrl.searchParams;
    const bookings = await listOtBookings(ctx.clinicId, {
      date: sp.get("date") || undefined,
      status: sp.get("status") || undefined,
      otRoom: sp.get("otRoom") || undefined,
    });
    return json({ ok: true, bookings });
  }
);

export const POST = inpatientRoute(
  { requiredModules: ["inpatient", "ot"], permission: "ot.manage" },
  async (req, ctx) => {
    const data = createOtBookingSchema.parse(await req.json());
    const booking = await createOtBooking(ctx, data);
    return json({ ok: true, booking }, 201);
  }
);
