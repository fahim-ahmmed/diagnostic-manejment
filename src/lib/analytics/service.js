// অ্যানালিটিক্স গণনা (সার্ভার)। সব কোয়েরি scoped().aggregate দিয়ে (শুরুতে clinicId $match), দিনের সীমা ঢাকার সময়ে।
import { scoped } from "../db/scoped.js";
import Appointment from "../models/Appointment.js";
import Patient from "../models/Patient.js";
import { InvoiceView, PaymentView } from "./sources.js";
import { todayDhaka } from "../opd/dates.js";
import { classifyVisits, dhakaDateOf, dhakaRangeBounds, fillDaily, sumField, topN } from "./bucket.js";

const NET = { $cond: [{ $eq: ["$type", "refund"] }, { $multiply: ["$amount", -1] }, "$amount"] };

/** আজকের কার্ড: রোগী, কালেকশন, বাকি */
export async function getTodaySummary(clinicId, now = new Date()) {
  const today = todayDhaka(now);
  const { start, end } = dhakaRangeBounds(today, today);
  const appts = scoped(Appointment, clinicId);
  const invoices = scoped(InvoiceView, clinicId);
  const payments = scoped(PaymentView, clinicId);

  const [apptPatients, invPatients, collection, dueToday, dueTotal] = await Promise.all([
    appts.aggregate([{ $match: { date: today, status: { $ne: "cancelled" } } }, { $group: { _id: "$patientId" } }]),
    invoices.aggregate([{ $match: { createdAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } }, { $group: { _id: "$patientId" } }]),
    payments.aggregate([{ $match: { date: today } }, { $group: { _id: null, total: { $sum: NET } } }]),
    invoices.aggregate([{ $match: { createdAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } }, { $group: { _id: null, total: { $sum: "$due" } } }]),
    invoices.aggregate([{ $match: { status: { $ne: "cancelled" }, due: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: "$due" }, count: { $sum: 1 } } }]),
  ]);

  const patientIds = new Set([...apptPatients, ...invPatients].map((r) => String(r._id)));
  return {
    date: today,
    patients: patientIds.size,
    collection: collection[0]?.total ?? 0,
    dueToday: dueToday[0]?.total ?? 0,
    dueTotal: dueTotal[0]?.total ?? 0,
    dueInvoices: dueTotal[0]?.count ?? 0,
  };
}

/** তারিখ রেঞ্জের সব রিপোর্ট (from/to ঢাকার দিন, দুই প্রান্তসহ) */
export async function getRangeReport(clinicId, from, to) {
  const { start, end } = dhakaRangeBounds(from, to);
  const appts = scoped(Appointment, clinicId);
  const invoices = scoped(InvoiceView, clinicId);
  const payments = scoped(PaymentView, clinicId);
  const patients = scoped(Patient, clinicId);

  const [daily, methods, topTests, doctors, visitPairs] = await Promise.all([
    payments.aggregate([
      { $match: { date: { $gte: from, $lte: to } } },
      { $group: { _id: "$date", income: { $sum: NET } } },
    ]),
    payments.aggregate([
      { $match: { date: { $gte: from, $lte: to } } },
      { $group: { _id: "$method", total: { $sum: NET }, count: { $sum: 1 } } },
    ]),
    invoices.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } } },
      { $unwind: "$items" },
      { $match: { "items.type": { $in: ["test", "package"] } } },
      { $unwind: "$items.tests" },
      {
        $group: {
          _id: "$items.tests.code",
          name: { $first: "$items.tests.name" },
          count: { $sum: { $ifNull: ["$items.qty", 1] } },
          revenue: { $sum: { $cond: [{ $eq: ["$items.type", "test"] }, { $ifNull: ["$items.amount", 0] }, 0] } },
        },
      },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 50 },
    ]),
    appts.aggregate([
      { $match: { date: { $gte: from, $lte: to }, status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: "$doctorId",
          name: { $first: "$doctorName" },
          appointments: { $sum: 1 },
          patientSet: { $addToSet: "$patientId" },
          income: { $sum: { $cond: [{ $in: ["$status", ["arrived", "seen"]] }, "$fee", 0] } },
        },
      },
      { $project: { name: 1, appointments: 1, income: 1, patients: { $size: "$patientSet" } } },
      { $sort: { patients: -1, name: 1 } },
    ]),
    appts.aggregate([
      { $match: { date: { $gte: from, $lte: to }, status: { $ne: "cancelled" } } },
      { $group: { _id: { date: "$date", patientId: "$patientId" } } },
      { $limit: 50000 },
    ]),
  ]);

  // নতুন বনাম পুরনো: ভিজিট করা রোগীদের নিবন্ধনের ঢাকার তারিখ
  const visits = visitPairs.map((r) => ({ date: r._id.date, patientId: String(r._id.patientId) }));
  const ids = [...new Set(visits.map((v) => v.patientId))];
  const createdDateById = {};
  for (let i = 0; i < ids.length; i += 5000) {
    const docs = await patients.find({ _id: { $in: ids.slice(i, i + 5000) } }).select("createdAt").lean();
    for (const d of docs) createdDateById[String(d._id)] = dhakaDateOf(d.createdAt);
  }

  const dailyIncome = fillDaily(daily.map((r) => ({ date: r._id, income: r.income })), from, to, ["income"]);
  const methodRows = methods.map((r) => ({ method: r._id || "অজানা", total: r.total, count: r.count })).sort((a, b) => b.total - a.total);
  const tests = topN(topTests.map((r) => ({ code: r._id, name: r.name || r._id, count: r.count, revenue: r.revenue })), 10, { by: "count" });
  const doctorRows = doctors.map((r) => ({ doctorId: String(r._id), name: r.name || "-", patients: r.patients, appointments: r.appointments, income: r.income }));

  return {
    from,
    to,
    totalIncome: sumField(dailyIncome, "income"),
    dailyIncome,
    methods: methodRows,
    topTests: tests,
    doctors: doctorRows,
    newVsReturning: classifyVisits(visits, createdDateById, from, to),
  };
}
