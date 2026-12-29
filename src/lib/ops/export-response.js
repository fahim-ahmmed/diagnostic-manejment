// এক্সপোর্ট রুটের শেয়ার্ড HTTP উত্তর (server-only)
import { iteratorToWebStream } from "./zip.js";
import { exportFileName } from "./export-spec.js";

export function zipResponse(generator, clinicSlug) {
  const filename = exportFileName(clinicSlug);
  return new Response(iteratorToWebStream(generator), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
