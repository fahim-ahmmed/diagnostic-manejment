import { json } from "@/lib/api.js";
import { badRequest, notFound } from "@/lib/errors.js";
import { clinicRoute } from "@/lib/tenant/route.js";
import { findByVerifyCode } from "@/lib/lab/service.js";
import { normalizeVerifyCode } from "@/lib/lab/verify.js";

// স্টাফের জন্য: রিপোর্টে ছাপা যাচাই কোড দিয়ে রিপোর্ট আসল কিনা মিলিয়ে দেখা (লগইন লাগে)
export const GET = clinicRoute("lab.view", async (req, ctx) => {
  const code = normalizeVerifyCode(new URL(req.url).searchParams.get("code"));
  if (code.length !== 8) throw badRequest("invalid_code", "যাচাই কোড ৮ অক্ষরের (যেমন ABCD-2345)");
  const found = await findByVerifyCode(ctx.clinicId, code);
  if (!found) throw notFound("code_not_found", "এই কোডে কোনো রিপোর্ট পাওয়া যায়নি");
  return json({ ok: true, ...found });
});
