import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { connectDB } from "@/lib/db/connect.js";
import { scoped } from "@/lib/db/scoped.js";
import { readSequences } from "@/lib/db/counter.js";
import Doctor from "@/lib/models/Doctor.js";
import Appointment from "@/lib/models/Appointment.js";
import AppointmentActions from "@/components/AppointmentActions.jsx";
import { todayDhaka, addDays, formatDateBn } from "@/lib/opd/dates.js";
import { isValidDateString } from "@/lib/catalog/schedule.js";
import { APPOINTMENT_STATUSES, STATUS_LABELS_BN } from "@/lib/opd/status.js";
import { serialKey } from "@/lib/patients/number.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";

export const metadata = { title: "সিরিয়াল" };

const STATUS_CLASS = {
  booked: "bg-default-100 text-default-700",
  arrived: "bg-primary-50 text-primary-700",
  seen: "bg-success-50 text-success-700",
  cancelled: "bg-danger-50 text-danger-700",
  no_show: "bg-warning-50 text-warning-700",
};

export default async function AppointmentsPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "opd.view" });
  const canBook = hasPermission(role, "opd.book");
  const canUpdate = hasPermission(role, "opd.update");
  const sp = await searchParams;

  const today = todayDhaka();
  const date = isValidDateString(sp?.date) ? sp.date : today;
  const doctorId = /^[a-f0-9]{24}$/i.test(sp?.doctorId || "") ? sp.doctorId : "";
  const status = APPOINTMENT_STATUSES.includes(sp?.status) ? sp.status : "";

  await connectDB();
  const filter = { date };
  if (doctorId) filter.doctorId = doctorId;
  if (status) filter.status = status;

  const [doctors, appts] = await Promise.all([
    scoped(Doctor, clinicId).find({ active: true }).select("name").sort({ sortOrder: 1, name: 1 }).lean(),
    scoped(Appointment, clinicId).find(filter).sort({ doctorName: 1, slotStart: 1, serialNo: 1 }).lean(),
  ]);

  // ডাক্তার+স্লট অনুযায়ী গ্রুপ
  const groups = new Map();
  for (const a of appts) {
    const k = `${a.doctorId}|${a.slotStart}`;
    if (!groups.has(k)) groups.set(k, { doctorId: String(a.doctorId), doctorName: a.doctorName, slotStart: a.slotStart, slotEnd: a.slotEnd, items: [] });
    groups.get(k).items.push(a);
  }
  const groupList = [...groups.values()];
  const issued = await readSequences(clinicId, groupList.map((g) => serialKey(g.doctorId, date, g.slotStart)));

  const counts = APPOINTMENT_STATUSES.reduce((o, s) => ({ ...o, [s]: appts.filter((a) => a.status === s).length }), {});
  const qs = (over) => {
    const m = { date, doctorId, status, ...over };
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(m)) if (v) u.set(k, v);
    return `/dashboard/appointments?${u}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">সিরিয়াল: {formatDateBn(date)}{date === today ? " (আজ)" : ""}</h1>
        {canBook ? (
          <Link href="/dashboard/appointments/new" className="rounded-medium bg-primary px-4 py-2 text-sm text-white">নতুন সিরিয়াল</Link>
        ) : null}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <div className="flex items-center gap-2">
          <Link href={qs({ date: addDays(date, -1) })} className="rounded-medium border border-default-200 px-3 py-2 hover:border-primary">←</Link>
          <input type="date" name="date" defaultValue={date} className="rounded-medium border border-default-200 px-3 py-2" />
          <Link href={qs({ date: addDays(date, 1) })} className="rounded-medium border border-default-200 px-3 py-2 hover:border-primary">→</Link>
          {date !== today ? <Link href={qs({ date: today })} className="px-2 text-primary hover:underline">আজ</Link> : null}
        </div>
        <label className="flex flex-col gap-1">
          <span className="font-medium">ডাক্তার</span>
          <select name="doctorId" defaultValue={doctorId} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">সব</option>
            {doctors.map((d) => (
              <option key={String(d._id)} value={String(d._id)}>{d.name}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">অবস্থা</span>
          <select name="status" defaultValue={status} className="rounded-medium border border-default-200 bg-white px-3 py-2">
            <option value="">সব</option>
            {APPOINTMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABELS_BN[s]}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
      </form>

      <p className="text-sm text-default-600">
        মোট {toBnDigits(appts.length)} · উপস্থিত {toBnDigits(counts.arrived)} · দেখা হয়েছে {toBnDigits(counts.seen)} · বাতিল {toBnDigits(counts.cancelled)} · আসেনি {toBnDigits(counts.no_show)}
      </p>

      {groupList.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">
          এই দিনে কোনো সিরিয়াল নেই।
        </p>
      ) : (
        groupList.map((g) => {
          const key = serialKey(g.doctorId, date, g.slotStart);
          return (
            <section key={key} className="overflow-hidden rounded-medium border border-default-200 bg-white">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-default-200 bg-default-50 px-4 py-3">
                <h2 className="font-semibold">{g.doctorName}</h2>
                <p className="text-sm text-default-600">
                  {toBnDigits(g.slotStart)}–{toBnDigits(g.slotEnd)} · সিরিয়াল দেওয়া হয়েছে {toBnDigits(issued.get(key) ?? 0)}টি
                </p>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <tbody>
                    {g.items.map((a) => {
                      const id = String(a._id);
                      return (
                        <tr key={id} className={`border-b border-default-100 last:border-0 ${a.status === "cancelled" || a.status === "no_show" ? "text-default-400" : ""}`}>
                          <td className="w-16 px-4 py-3 text-xl font-semibold">{toBnDigits(a.serialNo)}</td>
                          <td className="px-4 py-3">
                            <Link href={`/dashboard/patients/${String(a.patientId)}`} className="font-medium hover:text-primary">{a.patientName}</Link>
                            <p className="text-xs text-default-500"><span className="font-mono">{a.patientNo}</span>{a.patientPhone ? ` · ${a.patientPhone}` : ""}</p>
                          </td>
                          <td className="px-4 py-3">{formatBDT(a.fee)}</td>
                          <td className="px-4 py-3">
                            <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_CLASS[a.status]}`}>{STATUS_LABELS_BN[a.status]}</span>
                            {a.status === "cancelled" && a.cancelReason ? <p className="mt-1 text-xs">{a.cancelReason}</p> : null}
                          </td>
                          <td className="px-4 py-3"><AppointmentActions id={id} status={a.status} canUpdate={canUpdate} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
