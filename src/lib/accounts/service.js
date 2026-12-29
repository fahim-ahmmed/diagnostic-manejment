// হিসাব (Accounts) সার্ভার-লজিক: খরচ, ক্যাশ ক্লোজিং, রিপোর্ট। সব কোয়েরি scoped()।
// বিলিংয়ের ডেটা শুধু invoice-access.js দিয়ে পড়া হয়।
import mongoose from "mongoose";
import { connectDB } from "../db/connect.js";
import { scoped } from "../db/scoped.js";
import { isDuplicateKey } from "../db/errors.js";
import { badRequest, conflict, forbidden, notFound } from "../errors.js";
import { writeAudit } from "../audit.js";
import { hasPermission } from "../permissions.js";
import { getModuleSettings, saveModuleSettings } from "../settings/module-settings.js";
import Expense from "../models/Expense.js";
import CashClosing from "../models/CashClosing.js";
import CommissionPayout from "../models/CommissionPayout.js";
import Commission from "../models/Commission.js";
import Referrer from "../models/Referrer.js";
import { ACCOUNTS_SETTINGS_KEY, DEFAULT_EXPENSE_CATEGORIES, normalizeCategories } from "./categories.js";
import { cashExpectedByCounter, canCloseCounter, evaluateClosing } from "./cash.js";
import { todayDhaka } from "./dates.js";
import {
  buildDueList, buildIncomeExpense, buildProfitLoss, buildReferrerPayables,
} from "./reports.js";
import { getDiscountedInvoicesBetween, getInvoicesWithDue, getPaymentTotals, getPaymentsOn } from "./invoice-access.js";
import { groupDiscountsByDoctor } from "../referral/doctor-discounts.js";
import { getCommissionSettings } from "../referral/service.js";

export const PAGE_SIZE = 50;

// ---------- সেটিংস (খরচের ক্যাটাগরি) ----------
export async function getAccountsSettings(clinicId) {
  const s = await getModuleSettings(clinicId, ACCOUNTS_SETTINGS_KEY, { expenseCategories: DEFAULT_EXPENSE_CATEGORIES });
  return { expenseCategories: normalizeCategories(s.expenseCategories) };
}

export async function saveAccountsSettings(ctx, values) {
  const out = {};
  if (values.expenseCategories) out.expenseCategories = normalizeCategories(values.expenseCategories);
  if (Object.keys(out).length) await saveModuleSettings(ctx, ACCOUNTS_SETTINGS_KEY, out);
  return getAccountsSettings(ctx.clinicId);
}

// ---------- দিনের লক ----------
export async function isDayClosed(clinicId, date) {
  await connectDB();
  return (await scoped(CashClosing, clinicId).countDocuments({ date, status: "closed" })) > 0;
}

async function assertDayOpen(clinicId, date) {
  if (await isDayClosed(clinicId, date)) {
    throw conflict("day_closed", `${date} এর ক্যাশ ক্লোজ করা আছে। অ্যাডমিন কারণসহ খুললে তবেই বদলানো যাবে`);
  }
}

// ---------- খরচ ----------
function expenseFilter({ from, to, category }) {
  const f = {};
  if (from || to) f.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  if (category) f.category = category;
  return f;
}

export async function listExpenses(clinicId, filters = {}, page = 1) {
  await connectDB();
  const f = expenseFilter(filters);
  const e = scoped(Expense, clinicId);
  const [items, total, sumRows] = await Promise.all([
    e.find(f).sort({ date: -1, createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    e.countDocuments(f),
    e.aggregate([{ $match: f }, { $group: { _id: null, sum: { $sum: "$amount" } } }]),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sum: sumRows[0]?.sum ?? 0 };
}

export async function listExpensesAll(clinicId, filters = {}) {
  await connectDB();
  return scoped(Expense, clinicId).find(expenseFilter(filters)).sort({ date: -1 }).limit(20000).lean();
}

async function assertCategory(clinicId, category) {
  const { expenseCategories } = await getAccountsSettings(clinicId);
  if (!expenseCategories.includes(category)) throw badRequest("invalid_category", "এই ক্যাটাগরি তালিকায় নেই; আগে ক্যাটাগরি যোগ করুন");
}

export async function createExpense(ctx, body) {
  await connectDB();
  await assertCategory(ctx.clinicId, body.category);
  await assertDayOpen(ctx.clinicId, body.date);
  const doc = await scoped(Expense, ctx.clinicId).create({ ...body, createdBy: ctx.user?.id, createdByName: ctx.user?.name ?? "" });
  const obj = doc.toObject();
  await writeAudit(ctx, { action: "expense.create", entity: "expense", entityId: obj._id, after: obj });
  return obj;
}

export async function updateExpense(ctx, id, body) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) throw notFound("expense_not_found");
  const e = scoped(Expense, ctx.clinicId);
  const before = await e.findById(id).lean();
  if (!before) throw notFound("expense_not_found");
  await assertDayOpen(ctx.clinicId, before.date);
  if (body.date && body.date !== before.date) await assertDayOpen(ctx.clinicId, body.date);
  if (body.category && body.category !== before.category) await assertCategory(ctx.clinicId, body.category);
  const after = await e.findOneAndUpdate({ _id: id }, { $set: body }, { new: true, runValidators: true }).lean();
  await writeAudit(ctx, { action: "expense.update", entity: "expense", entityId: id, before, after });
  return after;
}

export async function deleteExpense(ctx, id) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) throw notFound("expense_not_found");
  const e = scoped(Expense, ctx.clinicId);
  const before = await e.findById(id).lean();
  if (!before) throw notFound("expense_not_found");
  await assertDayOpen(ctx.clinicId, before.date);
  await e.deleteOne({ _id: id });
  await writeAudit(ctx, { action: "expense.delete", entity: "expense", entityId: id, before });
  return { ok: true };
}

// ---------- ক্যাশ ক্লোজিং ----------
/** একটা দিনের কাউন্টার-ভিত্তিক প্রত্যাশিত নগদ + ক্লোজিং অবস্থা */
export async function getCashDay(clinicId, date) {
  await connectDB();
  const [payments, closings] = await Promise.all([
    getPaymentsOn(clinicId, date),
    scoped(CashClosing, clinicId).find({ date }).lean(),
  ]);
  const closingByKey = new Map(closings.map((c) => [c.counterId, c]));
  const rows = cashExpectedByCounter(payments).map((r) => ({ ...r, closing: closingByKey.get(r.counterId) ?? null }));
  // পেমেন্ট নেই কিন্তু ক্লোজিং আছে (যেমন শূন্য ক্লোজিং)
  for (const c of closings) if (!rows.some((r) => r.counterId === c.counterId)) {
    rows.push({ counterId: c.counterId, label: c.counterLabel || c.counterId, cashIn: 0, cashRefund: 0, expected: 0, count: 0, receivedByIds: [], closing: c });
  }
  return { date, rows, locked: closings.some((c) => c.status === "closed") };
}

export async function closeCash(ctx, { date, counterId, counted, note }) {
  await connectDB();
  if (date > todayDhaka()) throw badRequest("future_date", "ভবিষ্যতের তারিখে ক্যাশ ক্লোজ করা যাবে না");
  const isManager = hasPermission(ctx.role, "accounts.manage");
  const payments = await getPaymentsOn(ctx.clinicId, date);
  const row = cashExpectedByCounter(payments).find((r) => r.counterId === counterId) ?? null;

  if (!canCloseCounter({ isManager, userId: ctx.user?.id, row })) {
    throw forbidden("not_your_counter", "আপনি শুধু নিজের নেওয়া নগদের কাউন্টার ক্লোজ করতে পারবেন");
  }
  const expected = row?.expected ?? 0;
  const ev = evaluateClosing({ expected, counted, note });
  if (!ev.ok) throw badRequest(ev.code, ev.message);

  const cc = scoped(CashClosing, ctx.clinicId);
  const now = new Date();
  const base = {
    expected: ev.expected, counted: ev.counted, difference: ev.difference,
    counterLabel: row?.label ?? counterId, byName: ctx.user?.name ?? "", note: note ?? "", status: "closed", closedAt: now,
  };
  const histEntry = { action: "close", by: ctx.user?.id, byName: ctx.user?.name, at: now, expected: ev.expected, counted: ev.counted };

  const existing = await cc.findOne({ date, counterId }).lean();
  let saved;
  if (existing) {
    if (existing.status === "closed") throw conflict("already_closed", "এই কাউন্টারের ক্লোজিং আগেই হয়ে গেছে");
    // reopened → closed (শর্তসাপেক্ষ, দুজন একসাথে বন্ধ করলে একজনই জেতে)
    saved = await cc.findOneAndUpdate({ _id: existing._id, status: "reopened" }, { $set: base, $push: { history: histEntry } }, { new: true }).lean();
    if (!saved) throw conflict("already_closed", "এই কাউন্টারের ক্লোজিং আগেই হয়ে গেছে");
  } else {
    try {
      const doc = await cc.create({ date, counterId, ...base, history: [histEntry], createdBy: ctx.user?.id });
      saved = doc.toObject();
    } catch (err) {
      if (isDuplicateKey(err)) throw conflict("already_closed", "এই কাউন্টারের ক্লোজিং আগেই হয়ে গেছে");
      throw err;
    }
  }
  await writeAudit(ctx, { action: "cash.close", entity: "cashClosing", entityId: saved._id, before: existing ?? null, after: saved, note: ev.difference !== 0 ? `পার্থক্য: ${ev.difference}` : undefined });
  return saved;
}

export async function reopenCash(ctx, id, reasonInput) {
  const reason = String(reasonInput ?? "").trim();
  if (reason.length < 5) throw badRequest("reason_required", "খোলার কারণ লিখুন (কমপক্ষে ৫ অক্ষর)");
  await connectDB();
  if (!mongoose.isValidObjectId(id)) throw notFound("closing_not_found");
  const cc = scoped(CashClosing, ctx.clinicId);
  const before = await cc.findById(id).lean();
  if (!before) throw notFound("closing_not_found");
  const now = new Date();
  const after = await cc
    .findOneAndUpdate(
      { _id: id, status: "closed" },
      { $set: { status: "reopened" }, $push: { history: { action: "reopen", by: ctx.user?.id, byName: ctx.user?.name, at: now, reason } } },
      { new: true }
    )
    .lean();
  if (!after) throw conflict("not_closed", "এই ক্লোজিং এখন বন্ধ অবস্থায় নেই");
  await writeAudit(ctx, { action: "cash.reopen", entity: "cashClosing", entityId: id, before, after, note: reason });
  return after;
}

export async function listClosings(clinicId, { from, to } = {}) {
  await connectDB();
  const f = from || to ? { date: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } } : {};
  return scoped(CashClosing, clinicId).find(f).sort({ date: -1, counterId: 1 }).limit(500).lean();
}

// ---------- রিপোর্ট ----------
async function expensesAndPayouts(clinicId, from, to) {
  const range = { date: { $gte: from, $lte: to } };
  const [expenses, payouts] = await Promise.all([
    scoped(Expense, clinicId).find(range).select("date category amount").limit(50000).lean(),
    scoped(CommissionPayout, clinicId).find(range).select("date amount").limit(50000).lean(),
  ]);
  return { expenses, payouts };
}

export async function loadIncomeExpense(clinicId, { from, to, granularity }) {
  await connectDB();
  const [payments, { expenses, payouts }] = await Promise.all([getPaymentTotals(clinicId, from, to), expensesAndPayouts(clinicId, from, to)]);
  return buildIncomeExpense({ payments, expenses, payouts, granularity, from, to });
}

export async function loadProfitLoss(clinicId, { from, to }) {
  await connectDB();
  const [payments, { expenses, payouts }] = await Promise.all([getPaymentTotals(clinicId, from, to), expensesAndPayouts(clinicId, from, to)]);
  return buildProfitLoss({ payments, expenses, payouts });
}

export async function loadDueList(clinicId) {
  const invoices = await getInvoicesWithDue(clinicId);
  return buildDueList(invoices, todayDhaka());
}

export async function loadReferrerPayables(clinicId) {
  await connectDB();
  const [referrers, commissions] = await Promise.all([
    scoped(Referrer, clinicId).find({}).limit(2000).lean(),
    scoped(Commission, clinicId)
      .find({ $or: [{ status: "due" }, { "recoveries.status": "pending" }] })
      .limit(20000)
      .lean(),
  ]);
  return buildReferrerPayables({ commissions, referrers });
}

export async function loadDoctorDiscounts(clinicId, { from, to }) {
  const [invoices, settings] = await Promise.all([getDiscountedInvoicesBetween(clinicId, from, to), getCommissionSettings(clinicId)]);
  return groupDiscountsByDoctor(invoices, settings);
}
