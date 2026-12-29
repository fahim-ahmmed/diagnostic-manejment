import { json } from "@/lib/api.js";
import { inpatientRoute } from "@/lib/inpatient/route.js";
import { createBed, listBeds } from "@/lib/inpatient/service.js";
import { createBedSchema } from "@/lib/validators/inpatient.js";

export const GET = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.view" }, async (req, ctx) => {
  const sp = req.nextUrl.searchParams;
  const beds = await listBeds(ctx.clinicId, {
    wardId: sp.get("wardId") || undefined,
    status: sp.get("status") || undefined,
    active: sp.get("active") || undefined,
  });
  return json({ ok: true, beds });
});

export const POST = inpatientRoute({ requiredModules: ["inpatient"], permission: "inpatient.manage" }, async (req, ctx) => {
  const data = createBedSchema.parse(await req.json());
  const bed = await createBed(ctx, data);
  return json({ ok: true, bed }, 201);
});
