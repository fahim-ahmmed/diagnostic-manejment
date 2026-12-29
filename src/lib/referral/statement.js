// রেফারার/ডাক্তার স্টেটমেন্ট ও কমিশন সারাংশ (Pure)
import { effectiveAmount } from "./lifecycle.js";
import { eligibleRecoveries } from "./payout.js";

const int = (v) => Math.trunc(Number(v) || 0);

/** মাসের সারাংশ: স্ট্যাটাস অনুযায়ী যোগফল ও রেফারার অনুযায়ী ভাগ */
export function summarizeCommissions(commissions = []) {
  const totals = { count: 0, due: 0, paid: 0, void: 0, dueAmount: 0, paidAmount: 0, discountDeduction: 0, grossAmount: 0 };
  const byReferrer = new Map();
  for (const c of commissions) {
    const status = c.status === "paid" || c.status === "void" ? c.status : "due";
    totals.count += 1;
    totals[status] += 1;
    if (status === "void") continue;
    const eff = effectiveAmount(c);
    totals.grossAmount += int(c.grossAmount);
    totals.discountDeduction += int(c.discountDeduction);
    if (status === "due") totals.dueAmount += eff;
    else totals.paidAmount += int(c.paidAmount ?? eff);

    const key = String(c.referrerId);
    const row = byReferrer.get(key) ?? { referrerId: key, referrerName: c.referrerName ?? "", count: 0, dueAmount: 0, paidAmount: 0 };
    row.count += 1;
    if (status === "due") row.dueAmount += eff;
    else row.paidAmount += int(c.paidAmount ?? eff);
    byReferrer.set(key, row);
  }
  return { totals, byReferrer: [...byReferrer.values()].sort((a, b) => b.dueAmount - a.dueAmount) };
}

/**
 * ছাপার যোগ্য স্টেটমেন্ট।
 * @param commissions  এই রেফারারের কমিশন (সময়সীমায়)
 * @param foreignCommissions  অন্য রেফারারের কমিশন, যেগুলোতে এই রেফারারের ডাক্তারের ডিসকাউন্ট-কর্তন (recovery) আছে
 */
export function buildStatement({ referrer, commissions = [], foreignCommissions = [], from = "", to = "" } = {}) {
  const live = commissions.filter((c) => c.status !== "void");
  const lines = live
    .slice()
    .sort((a, b) => (a.date === b.date ? String(a.invoiceNo).localeCompare(String(b.invoiceNo)) : a.date < b.date ? -1 : 1))
    .map((c) => ({
      id: String(c._id ?? c.id ?? ""),
      invoiceNo: c.invoiceNo,
      date: c.date,
      base: int(c.base),
      grossAmount: int(c.grossAmount),
      discountDeduction: int(c.discountDeduction),
      adjustment: int(c.adjustment),
      net: effectiveAmount(c),
      status: c.status,
    }));

  // একই কমিশন দুই তালিকায় থাকলে recovery দুবার গোনা ঠেকাতে id ধরে একত্র
  const merged = new Map();
  for (const c of [...commissions, ...foreignCommissions]) merged.set(String(c._id ?? c.id), c);
  const recoveryLines = eligibleRecoveries([...merged.values()], {
    referrerId: referrer?.id,
    doctorId: referrer?.doctorId,
  }).map((r) => ({
    ...r,
    label: r.kind === "clawback" ? "ফেরতযোগ্য (বাতিল/রিফান্ড)" : "ডিসকাউন্ট কর্তন (অন্য রেফারারের ইনভয়েস)",
  }));

  const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
  const dueLines = lines.filter((l) => l.status === "due");
  const totals = {
    count: lines.length,
    grossCommission: sum(lines, (l) => l.grossAmount),
    discountDeduction: sum(lines, (l) => l.discountDeduction),
    adjustments: sum(lines, (l) => l.adjustment),
    netCommission: sum(lines, (l) => l.net),
    alreadyPaid: sum(live.filter((c) => c.status === "paid"), (c) => int(c.paidAmount ?? effectiveAmount(c))),
    dueCommission: sum(dueLines, (l) => l.net),
    recoveries: sum(recoveryLines, (r) => r.amount),
  };
  totals.netPayable = totals.dueCommission - totals.recoveries;
  return { referrer, from, to, lines, recoveryLines, totals };
}
