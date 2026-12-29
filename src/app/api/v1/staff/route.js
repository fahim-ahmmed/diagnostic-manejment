import { json } from "@/lib/api.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { writeAudit } from "@/lib/audit.js";
import { getStaffService } from "@/lib/staff/index.js";
import { createStaffSchema } from "@/lib/validators/staff.js";

export const GET = clinicRoute("staff.manage", async (_req, ctx) => {
  const staff = await getStaffService();
  return json({
    ok: true,
    staff: await staff.list(ctx.clinicId),
    activeCount: await staff.countActive(ctx.clinicId),
    maxStaff: ctx.clinic.limits?.maxStaff ?? null,
  });
});

// সার্ভার-সাইড ইউজার তৈরি (পাবলিক সাইন-আপ বন্ধই থাকে)। clinicId সেশন থেকে, বডি থেকে নয়।
export const POST = clinicRoute("staff.manage", async (req, ctx) => {
  const input = createStaffSchema.parse(await req.json());
  const staff = await getStaffService();
  const created = await staff.create({ clinic: ctx.clinic, input });
  await writeAudit(ctx, {
    action: "staff.create", entity: "user", entityId: created.id,
    after: { name: created.name, email: created.email, role: created.role },
  });
  return json({ ok: true, staff: created }, 201);
});
