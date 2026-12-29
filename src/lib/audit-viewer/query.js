// অডিট ফিল্টার → Mongo ফিল্টার (Pure)
import { isValidDateString } from "../catalog/schedule.js";
import { dhakaRangeBounds } from "../analytics/bucket.js";

export const AUDIT_PAGE_SIZE = 30;

export function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * params: { userId?, user?, entity?, action?, entityId?, from?, to? }  (from/to ঢাকার তারিখ)
 * action/entity: উপসর্গ মিল ("invoice" → invoice.create, invoice.cancel ...), user: নাম/আইডির অংশ
 */
export function buildAuditFilter(params = {}) {
  const f = {};
  const user = String(params.user || "").trim();
  if (params.userId) f.userId = String(params.userId);
  else if (user) f.$or = [{ userName: new RegExp(escapeRegex(user), "i") }, { userId: user }];
  const entity = String(params.entity || "").trim();
  if (entity) f.entity = new RegExp(`^${escapeRegex(entity)}`, "i");
  const action = String(params.action || "").trim();
  if (action) f.action = new RegExp(`^${escapeRegex(action)}`, "i");
  const entityId = String(params.entityId || "").trim();
  if (entityId) f.entityId = entityId;

  const from = isValidDateString(params.from) ? params.from : null;
  const to = isValidDateString(params.to) ? params.to : null;
  if (from || to) {
    const range = {};
    if (from) range.$gte = dhakaRangeBounds(from, from).start;
    if (to) range.$lt = dhakaRangeBounds(to, to).end;
    f.createdAt = range;
  }
  return f;
}
