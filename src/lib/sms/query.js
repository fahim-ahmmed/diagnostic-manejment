// SMS লগের ফিল্টার → Mongo ফিল্টার (Pure)
import { isValidDateString } from "../catalog/schedule.js";
import { dhakaRangeBounds } from "../analytics/bucket.js";
import { fromBnDigits } from "../money.js";
import { escapeRegex } from "../audit-viewer/query.js";

export const SMS_PAGE_SIZE = 50;

/** params: { status?, template?, to? (নম্বরের অংশ), from?, toDate? } (তারিখ ঢাকার YYYY-MM-DD) */
export function buildSmsLogFilter(params = {}) {
  const f = {};
  if (["queued", "sent", "failed"].includes(params.status)) f.status = params.status;
  if (params.template) f.template = String(params.template);
  const to = fromBnDigits(String(params.to || "")).replace(/[\s\-+]/g, "");
  if (to) f.to = new RegExp(escapeRegex(to));
  const from = isValidDateString(params.from) ? params.from : null;
  const till = isValidDateString(params.toDate) ? params.toDate : null;
  if (from || till) {
    const range = {};
    if (from) range.$gte = dhakaRangeBounds(from, from).start;
    if (till) range.$lt = dhakaRangeBounds(till, till).end;
    f.createdAt = range;
  }
  return f;
}
