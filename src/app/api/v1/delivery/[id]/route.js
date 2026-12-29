import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { getDelivery, updateDelivery } from "@/lib/inpatient/delivery-service.js";
import { updateDeliverySchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute(
  { requiredModules: ["inpatient", "delivery"], permission: "delivery.view" },
  async (_req, ctx, { params }) => {
    const { id } = await params;
    const delivery = await getDelivery(ctx.clinicId, id);
    return json({ ok: true, delivery });
  }
);

export const PATCH = inpatientRoute(
  { requiredModules: ["inpatient", "delivery"], permission: "delivery.write" },
  async (req, ctx, { params }) => {
    const { id } = await params;
    const data = updateDeliverySchema.parse(await req.json());
    const delivery = await updateDelivery(ctx, id, data);
    return json({ ok: true, delivery });
  }
);
