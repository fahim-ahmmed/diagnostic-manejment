import { json } from "@/lib/api.js";
import { assertObjectId } from "@/lib/ids.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { requirePermission } from "@/lib/tenant/guards.js";
import { orderActionSchema } from "@/lib/validators/lab.js";
import {
  collectSample, startProcessing, saveResults, approveOrder, reopenOrder, deliverOrder,
} from "@/lib/lab/service.js";

// প্রতিটা অ্যাকশনের আলাদা পারমিশন
const PERMISSION = {
  collect: "lab.entry",
  process: "lab.entry",
  save: "lab.entry",
  submit: "lab.entry",
  approve: "lab.approve",
  reopen: "lab.approve",
  deliver: "lab.print",
};

export const POST = clinicRoute("lab.view", async (req, ctx, { params }) => {
  const { id } = await params;
  assertObjectId(id);
  const body = orderActionSchema.parse(await req.json());
  requirePermission(ctx, PERMISSION[body.action]);

  switch (body.action) {
    case "collect":
      return json({ ok: true, order: await collectSample(ctx, id) });
    case "process":
      return json({ ok: true, order: await startProcessing(ctx, id) });
    case "save":
      return json({ ok: true, ...(await saveResults(ctx, id, { values: body.values, note: body.note, submit: false })) });
    case "submit":
      return json({ ok: true, ...(await saveResults(ctx, id, { values: body.values, note: body.note, submit: true })) });
    case "approve":
      return json({ ok: true, order: await approveOrder(ctx, id) });
    case "reopen":
      return json({ ok: true, order: await reopenOrder(ctx, id, body.reason) });
    case "deliver":
      return json({ ok: true, order: await deliverOrder(ctx, id, { to: body.to, note: body.note }) });
    default:
      return json({ ok: false, code: "bad_action" }, 400);
  }
});
