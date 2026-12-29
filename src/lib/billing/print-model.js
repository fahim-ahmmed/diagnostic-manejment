// ছাপার ভিউ-মডেল (Pure): ইনভয়েস + টেমপ্লেট + ক্লিনিক → এক কপির দৃশ্যমান ডেটা।
// সতর্কতা: এটি একটি হোয়াইটলিস্ট। শুধু এখানে নাম ধরে বসানো ফিল্ডই ছাপায় যায়; কমিশন সংক্রান্ত কিছুই কখনো নয়।
import { formatBDT, toBnDigits } from "../money.js";
import { formatDateBn } from "../opd/dates.js";
import { formatAge, GENDER_LABELS } from "../patients/age.js";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "./constants.js";
import { normalizeTemplateConfig, paperSpec, resolvePaper } from "./template-config.js";
import { isCode128Encodable } from "./barcode.js";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** createdAt → ঢাকার সময় "HH:MM" (বাংলা সংখ্যায়) */
export function dhakaTimeBn(dateLike) {
  const t = new Date(dateLike).getTime();
  if (!Number.isFinite(t)) return "";
  return toBnDigits(new Date(t + DHAKA_OFFSET_MS).toISOString().slice(11, 16));
}

/** কোন কপিগুলো কী ক্রমে ছাপা হবে (সেটিংসের printCopies, ক্রম: গ্রাহক, অফিস) */
export function copiesToPrint(settings) {
  const wanted = Array.isArray(settings?.printCopies) ? settings.printCopies : ["customer", "office"];
  const out = ["customer", "office"].filter((c) => wanted.includes(c));
  return out.length ? out : ["customer", "office"];
}

function paymentSummary(payments) {
  const net = Object.fromEntries(PAYMENT_METHODS.map((m) => [m, 0]));
  for (const p of payments || []) {
    if (!(p.method in net)) continue;
    net[p.method] += p.type === "refund" ? -(Number(p.amount) || 0) : Number(p.amount) || 0;
  }
  return PAYMENT_METHODS.filter((m) => net[m] > 0).map((m) => ({ label: PAYMENT_METHOD_LABELS[m], value: formatBDT(net[m]) }));
}

/**
 * input: { invoice, payments, template (config), clinic, copy: 'customer'|'office', isDuplicate }
 * clinic: { name, contact:{phone,email,address}, theme:{logo,primaryColor,headerText,footerText}, settings:{printSize} }
 */
export function buildInvoiceView({ invoice, payments = [], template, clinic = {}, copy = "customer", isDuplicate = false }) {
  const t = normalizeTemplateConfig(template).config;
  const L = t.labels;
  const show = t.show;
  const contact = clinic.contact || {};
  const theme = clinic.theme || {};
  const isOffice = copy === "office";
  const paper = resolvePaper(t, clinic.settings?.printSize);
  const spec = paperSpec(paper);

  const cancelled = invoice.status === "cancelled";
  const discountAmount = invoice.discount?.amount || 0;

  const logo = t.logo.mode === "none" ? "" : t.logo.mode === "custom" ? t.logo.data : theme.logo || "";
  const phones = t.phones.length ? t.phones : contact.phone ? [contact.phone] : [];

  // ডাক্তার (ভিজিট আইটেম থেকে)
  const doctors = [...new Set((invoice.items || []).filter((i) => i.type === "visit" && i.doctorName).map((i) => i.doctorName))];

  const patient = [{ label: L.patient, value: invoice.patient?.name || "" }];
  if (invoice.patient?.patientNo) patient.push({ label: L.patientNo, value: invoice.patient.patientNo });
  if (show.patientAge && invoice.patient?.age !== undefined && invoice.patient?.age !== null) {
    patient.push({ label: L.age, value: formatAge(invoice.patient.age, invoice.patient.ageUnit) });
  }
  if (show.patientGender && invoice.patient?.gender) {
    patient.push({ label: L.gender, value: GENDER_LABELS[invoice.patient.gender] || "" });
  }
  if (show.patientPhone && invoice.patient?.phone) patient.push({ label: L.phone, value: invoice.patient.phone });
  if (show.doctor && doctors.length) patient.push({ label: L.doctor, value: doctors.join(", ") });

  // শুধু অফিস কপি
  const office = [];
  if (isOffice) {
    if (show.cashier && invoice.createdByName) office.push({ label: L.cashier, value: invoice.createdByName });
    if (show.referrer && invoice.referrer?.name) office.push({ label: L.referrer, value: invoice.referrer.name });
    if (show.discountDoctor && discountAmount > 0 && invoice.discount?.doctorName) {
      office.push({ label: L.discountDoctor, value: invoice.discount.doctorName });
      if (invoice.discount.approvedByName) office.push({ label: "অনুমোদন", value: invoice.discount.approvedByName });
    }
  }

  const rows = (invoice.items || []).map((it) => ({
    name: it.type === "visit" && it.doctorName ? `${it.name} (${it.doctorName})` : it.name,
    includes: it.type === "package" ? (it.tests || []).map((x) => x.name) : [],
    qty: toBnDigits(it.qty),
    unitPrice: formatBDT(it.unitPrice),
    amount: formatBDT(it.amount),
  }));

  const totals = [{ key: "subtotal", label: L.subtotal, value: formatBDT(invoice.subtotal) }];
  if (discountAmount > 0) {
    const pctText = show.discountPercent ? ` (${toBnDigits(invoice.discount.percent)}%)` : "";
    totals.push({ key: "discount", label: `${L.discount}${pctText}`, value: `- ${formatBDT(discountAmount)}` });
  }
  if ((invoice.tax?.amount || 0) > 0) {
    totals.push({ key: "tax", label: `${L.tax} (${toBnDigits(invoice.tax.percent)}%)`, value: formatBDT(invoice.tax.amount) });
  }
  totals.push({ key: "total", label: L.total, value: formatBDT(invoice.total), strong: true });
  if (!cancelled) {
    totals.push({ key: "paid", label: L.paid, value: formatBDT(invoice.paid) });
    if (show.due) totals.push({ key: "due", label: L.due, value: formatBDT(invoice.due), strong: invoice.due > 0 });
  }

  const code = invoice.invoiceNo || "";
  const barcodeText = isCode128Encodable(code) ? code : invoice.invoiceSeq ? String(invoice.invoiceSeq) : "";

  return {
    copy,
    copyLabel: isOffice ? L.officeCopy : L.customerCopy,
    isDuplicate: !!isDuplicate,
    cancelled,
    paper,
    spec,
    style: {
      primaryColor: t.style.primaryColor || theme.primaryColor || "#0f766e",
      fontSize: t.style.fontSize,
      tableStyle: t.style.tableStyle,
      preset: t.preset,
    },
    labels: L,
    logo,
    pad: theme.invoicePadImage ? { image: theme.invoicePadImage, topMm: Number(theme.invoicePadTopMm ?? 42), bottomMm: Number(theme.invoicePadBottomMm ?? 22) } : null,
    header: {
      nameBn: t.clinicNameBn || clinic.name || "",
      nameEn: t.clinicNameEn,
      tagline: t.tagline,
      address: t.address || contact.address || "",
      phones,
      email: t.email || contact.email || "",
      registration: t.registration,
      headerText: t.headerText || theme.headerText || "",
    },
    title: theme.billTitle || L.title,
    meta: [
      { label: L.invoiceNo, value: invoice.invoiceNo },
      { label: L.date, value: `${formatDateBn(invoice.date)} ${dhakaTimeBn(invoice.createdAt)}`.trim() },
    ],
    patient,
    office,
    rows,
    totals,
    payments: show.paymentMethod && !cancelled ? paymentSummary(payments) : [],
    barcode: show.barcode && barcodeText ? barcodeText : null,
    qr: show.qr && code ? code : null,
    notes: t.notes,
    thankYou: t.thankYou,
    footerText: [theme.noteBn, theme.noteEn, theme.workingHour ? `(${theme.workingHour})` : "", theme.onlineReportInfo, t.footerText || theme.footerText].filter(Boolean).join(" • "),
    signature: show.signature ? { label: theme.signatoryLabel || L.signature } : null,
  };
}
