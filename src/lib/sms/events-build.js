// ইভেন্ট পে-লোড → পাঠানোর SMS (Pure)। DB/নেটওয়ার্ক নেই, তাই ফিক্সচার দিয়ে টেস্ট করা যায়।
import { renderTemplate } from "./render.js";
import { formatBDT } from "../money.js";
import { formatDateBn, todayDhaka } from "../opd/dates.js";

const skip = (reason) => ({ ok: false, reason });

function templateOf(settings, key) {
  const t = settings?.templates?.[key];
  return t && typeof t.text === "string" ? t : null;
}

/** appointment.created → সিরিয়াল নিশ্চিতকরণ */
export function buildAppointmentSms(appointment, settings) {
  const t = templateOf(settings, "appointment_created");
  if (!t || t.enabled === false) return skip("template_disabled");
  if (!appointment) return skip("no_data");
  if (appointment.status && appointment.status !== "booked") return skip("not_booked");
  const to = String(appointment.patientPhone || "").trim();
  if (!to) return skip("no_phone");
  const id = appointment.id ?? appointment._id;
  return {
    ok: true,
    to,
    template: "appointment_created",
    text: renderTemplate(t.text, {
      patientName: appointment.patientName,
      serialNo: appointment.serialNo,
      doctorName: appointment.doctorName,
      date: formatDateBn(appointment.date),
    }),
    dedupeKey: id ? `appointment.created:${id}` : undefined,
    ref: { type: "appointment", id: id ? String(id) : undefined },
  };
}

/** lab.report_approved → রিপোর্ট প্রস্তুত (একটা ল্যাব অর্ডারে একবারই; সংশোধিত ভার্সনে আবার যায় না) */
export function buildReportReadySms(labOrder, settings, now = new Date()) {
  const t = templateOf(settings, "report_ready");
  if (!t || t.enabled === false) return skip("template_disabled");
  if (!labOrder) return skip("no_data");
  const to = String(labOrder.patient?.phone || "").trim();
  if (!to) return skip("no_phone");
  const id = labOrder.id ?? labOrder._id;
  return {
    ok: true,
    to,
    template: "report_ready",
    text: renderTemplate(t.text, {
      patientName: labOrder.patient?.name,
      invoiceNo: labOrder.invoiceNo,
      date: formatDateBn(todayDhaka(now)),
    }),
    dedupeKey: id ? `lab.report_approved:${id}` : undefined,
    ref: { type: "labOrder", id: id ? String(id) : undefined },
  };
}

/** বাকি টাকার রিমাইন্ডার (ম্যানুয়াল); invoice = চুক্তির Invoice আকার */
export function buildDueReminderSms(invoice, settings, now = new Date()) {
  const t = templateOf(settings, "due_reminder");
  if (!t || t.enabled === false) return skip("template_disabled");
  if (!invoice) return skip("no_data");
  if (invoice.status && invoice.status !== "active") return skip("invoice_cancelled");
  const due = Math.trunc(Number(invoice.due) || 0);
  if (due <= 0) return skip("no_due");
  const to = String(invoice.patient?.phone || "").trim();
  if (!to) return skip("no_phone");
  const id = invoice.id ?? invoice._id;
  return {
    ok: true,
    to,
    template: "due_reminder",
    text: renderTemplate(t.text, {
      patientName: invoice.patient?.name,
      invoiceNo: invoice.invoiceNo,
      due: formatBDT(due),
      date: formatDateBn(todayDhaka(now)),
    }),
    ref: { type: "invoice", id: id ? String(id) : undefined },
  };
}

export const SKIP_REASON_BN = {
  template_disabled: "এই টেমপ্লেট বন্ধ আছে",
  no_data: "তথ্য পাওয়া যায়নি",
  not_booked: "সিরিয়াল বুকড অবস্থায় নেই",
  no_phone: "রোগীর ফোন নম্বর নেই",
  invoice_cancelled: "ইনভয়েস বাতিল",
  no_due: "কোনো বাকি নেই",
};
