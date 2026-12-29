import { clinicRoute } from "@/lib/tenant/route.js";
import { scoped } from "@/lib/db/scoped.js";
import Test from "@/lib/models/Test.js";
import { testsToCsv } from "@/lib/catalog/tests-csv.js";

export const GET = clinicRoute("tests.view", async (_req, ctx) => {
  const tests = await scoped(Test, ctx.clinicId).find().sort({ category: 1, name: 1 }).lean();
  // BOM যোগ করা হয় যাতে Excel এ বাংলা ঠিকমতো খোলে
  const body = "\uFEFF" + testsToCsv(tests);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tests-${ctx.clinic.slug}.csv"`,
    },
  });
});
