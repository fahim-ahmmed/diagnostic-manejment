import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { createDelivery, listDeliveries } from "@/lib/inpatient/delivery-service.js";
import { createDeliverySchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute(
  { requiredModules: ["inpatient", "delivery"], permission: "delivery.view" },
  async (req, ctx) => {
    const sp = req.nextUrl.searchParams;
    const res = await listDeliveries(ctx.clinicId, {
      q: sp.get("q") || undefined,
      type: sp.get("type") || undefined,
      page: sp.get("page") || 1,
      limit: sp.get("limit") || 50,
    });
    return json({ ok: true, ...res });
  }
);

export const POST = inpatientRoute(
  { requiredModules: ["inpatient", "delivery"], permission: "delivery.write" },
  async (req, ctx) => {
    const data = createDeliverySchema.parse(await req.json());
    const delivery = await createDelivery(ctx, data);
    return json({ ok: true, delivery }, 201);
  }
);
