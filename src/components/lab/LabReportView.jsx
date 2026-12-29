import { pickSignatories } from "@/lib/lab/signatories.js";
import { formatVerifyCode } from "@/lib/lab/verify.js";
import { formatAge, GENDER_LABELS } from "@/lib/patients/age.js";
import { toBnDigits } from "@/lib/money.js";
import { qrMatrix, qrPath } from "@/lib/billing/qr.js";

const FLAG_META = {
  H: { label: "HIGH ▲", cls: "bg-rose-100 text-rose-800 border-rose-300" },
  L: { label: "LOW ▼", cls: "bg-amber-100 text-amber-800 border-amber-300" },
  C: { label: "CRITICAL ●", cls: "bg-red-600 text-white border-red-700" },
};

function fmtTime(v) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleString("bn-BD", {
      timeZone: "Asia/Dhaka",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "";
  }
}

export default function LabReportView({ config, clinic, items }) {
  const c = config;
  const theme = clinic?.theme || {};
  const contact = clinic?.contact || {};
  const patient = items[0]?.patient || {};
  const signatories = pickSignatories(c.signatories, items.map((i) => i.testCode));
  const accent = theme.primaryColor || "#0f766e";

  const hasCustomPad = Boolean(theme.reportPadImage);
  const topMm = Number(theme.reportPadTopMm) || 38;
  const bottomMm = Number(theme.reportPadBottomMm) || 26;

  return (
    <article
      className="relative mx-auto bg-white text-[13px] leading-snug text-slate-900 shadow-sm print:shadow-none"
      style={{
        maxWidth: c.paper === "A5" ? "148mm" : "210mm",
        minHeight: hasCustomPad ? (c.paper === "A5" ? "210mm" : "297mm") : undefined,
        paddingTop: hasCustomPad ? `${topMm}mm` : "28px",
        paddingBottom: hasCustomPad ? `${bottomMm}mm` : "28px",
        paddingLeft: "28px",
        paddingRight: "28px",
        backgroundImage: hasCustomPad ? `url(${theme.reportPadImage})` : undefined,
        backgroundSize: hasCustomPad ? "100% 100%" : undefined,
        backgroundRepeat: "no-repeat",
      }}
    >
      {/* কাস্টম ফুল-পেজ ল্যাব প্যাড না থাকলে স্ট্যান্ডার্ড হেডার */}
      {!hasCustomPad ? (
        <header className="mb-4 flex items-center gap-4 border-b-2 pb-3" style={{ borderColor: accent }}>
          {c.showLogo && theme.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={theme.logo} alt="" className="h-16 w-auto object-contain" />
          ) : null}
          <div className="flex-1 text-center">
            <p className="text-xl font-extrabold tracking-tight" style={{ color: accent }}>
              {clinic?.name}
            </p>
            {theme.headerText ? <p className="text-xs text-slate-600">{theme.headerText}</p> : null}
            {c.headerText ? <p className="text-xs text-slate-600">{c.headerText}</p> : null}
            {contact.address ? <p className="text-xs text-slate-700">{contact.address}</p> : null}
            {contact.phone ? <p className="text-xs font-medium text-slate-700">হটলাইন: {contact.phone}</p> : null}
          </div>
        </header>
      ) : null}

      <div className="mb-3 text-center">
        <span
          className="inline-block rounded-full border px-4 py-0.5 text-sm font-bold uppercase tracking-wide"
          style={{ borderColor: accent, color: accent }}
        >
          {c.title || "ল্যাবরেটরি রিপোর্ট"}
        </span>
      </div>

      {/* রোগীর তথ্য বক্স (পপুলার-স্টাইল ২ কলাম) */}
      <section className="mb-5 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl border border-slate-400 bg-slate-50/70 p-3.5 text-[12.5px] print:bg-transparent">
        <p><span className="font-semibold text-slate-600">রোগীর নাম:</span> <b className="text-slate-950">{patient.name || "-"}</b></p>
        {c.showPatientNo ? <p><span className="font-semibold text-slate-600">UHID / রোগী নং:</span> <span className="font-mono font-bold">{patient.patientNo || "-"}</span></p> : null}
        {c.showAge || c.showGender ? (
          <p>
            {c.showAge ? <><span className="font-semibold text-slate-600">বয়স:</span> <b>{formatAge(patient.age, patient.ageUnit)}</b> </> : null}
            {c.showGender ? <>· <span className="font-semibold text-slate-600">লিঙ্গ:</span> <b>{GENDER_LABELS[patient.gender] || "-"}</b></> : null}
          </p>
        ) : null}
        {c.showInvoiceNo && items[0]?.invoiceNo ? (
          <p><span className="font-semibold text-slate-600">বিল / ইনভয়েস নং:</span> <span className="font-mono font-bold">{items[0].invoiceNo}</span></p>
        ) : null}
        {c.showPhone && patient.phone ? (
          <p><span className="font-semibold text-slate-600">মোবাইল:</span> <span className="font-mono">{patient.phone}</span></p>
        ) : null}
        {c.showSampleInfo && items[0]?.sampleBarcode ? (
          <p>
            <span className="font-semibold text-slate-600">স্যাম্পল আইডি:</span>{" "}
            <span className="font-mono font-semibold">{items[0].sampleBarcode}</span>
            {items[0].sampleCollectedAt ? <span className="text-[11px] text-slate-600"> ({fmtTime(items[0].sampleCollectedAt)})</span> : null}
          </p>
        ) : null}
      </section>

      {/* টেস্ট রেজাল্ট টেবিল */}
      {items.map((it, idx) => (
        <section
          key={`${it.testCode}-${idx}`}
          className="mb-6"
          style={c.pageBreakPerTest && idx > 0 ? { breakBefore: "page" } : { breakInside: "avoid" }}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              {it.testName}
            </h2>
            <div className="flex items-center gap-2 text-xs">
              {it.version > 1 ? (
                <span className="rounded border border-rose-700 bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700">
                  সংশোধিত (v{toBnDigits(it.version)})
                </span>
              ) : null}
              {it.correctionOpen ? (
                <span className="rounded border border-amber-700 bg-amber-50 px-1.5 py-0.5 text-amber-800">
                  সংশোধন চলছে
                </span>
              ) : null}
            </div>
          </div>

          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-y-2 border-slate-600 bg-slate-100 text-xs font-bold text-slate-800 print:bg-gray-100">
                <th className="px-2.5 py-2">পরীক্ষার নাম (Investigation)</th>
                <th className="px-2.5 py-2">ফলাফল (Result)</th>
                {c.showUnit ? <th className="px-2.5 py-2">একক (Unit)</th> : null}
                {c.showRange ? <th className="px-2.5 py-2">রেফারেন্স রেঞ্জ (Reference Range)</th> : null}
              </tr>
            </thead>
            <tbody>
              {(it.results || []).map((r, i) => {
                const flag = FLAG_META[r.flag];
                const abnormal = Boolean(flag);
                return (
                  <tr
                    key={`${r.key}-${i}`}
                    className={`border-b border-slate-200 ${abnormal ? "bg-rose-50/40 print:bg-transparent" : ""}`}
                  >
                    <td className="px-2.5 py-1.5 font-medium text-slate-900">{r.name}</td>
                    <td className={`px-2.5 py-1.5 ${abnormal ? "font-extrabold text-rose-800" : "font-semibold text-slate-900"}`}>
                      <span>{r.value || "-"}</span>
                      {c.showFlag && flag ? (
                        <span className={`ml-2 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${flag.cls}`}>
                          {flag.label}
                        </span>
                      ) : null}
                    </td>
                    {c.showUnit ? <td className="px-2.5 py-1.5 text-slate-700">{r.unit || "-"}</td> : null}
                    {c.showRange ? <td className="px-2.5 py-1.5 text-slate-700 whitespace-pre-line">{r.range || "-"}</td> : null}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {it.note ? (
            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800">
              <b>মন্তব্য / Note:</b> {it.note}
            </p>
          ) : null}
          {it.reason ? (
            <p className="mt-1 text-xs font-medium text-rose-700"><b>সংশোধনের কারণ:</b> {it.reason}</p>
          ) : null}

          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-600">
              অনুমোদন: <b>{it.approvedByName || "-"}</b>
              {it.approvedAt ? ` · ${fmtTime(it.approvedAt)}` : ""}
              {c.showVerifyCode && it.verifyCode ? ` · যাচাই কোড: ${formatVerifyCode(it.verifyCode)}` : ""}
            </p>
            {c.showVerifyCode && it.verifyCode ? (() => {
              const m = qrMatrix(formatVerifyCode(it.verifyCode));
              if (!m) return null;
              const { d, viewBox } = qrPath(m, 2);
              return (
                <svg width="46" height="46" viewBox={`0 0 ${viewBox} ${viewBox}`} aria-label={`QR: ${formatVerifyCode(it.verifyCode)}`} className="shrink-0">
                  <rect width={viewBox} height={viewBox} fill="#fff" />
                  <path d={d} fill="#000" />
                </svg>
              );
            })() : null}
          </div>
        </section>
      ))}

      {/* সিগনেচার ব্লক */}
      {signatories.length ? (
        <section className="mt-10 flex flex-wrap justify-between gap-8 px-4">
          {signatories.map((s) => (
            <div key={s.id} className="min-w-[160px] text-center text-xs">
              {s.signature ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.signature} alt="" className="mx-auto mb-1 h-12 object-contain" />
              ) : (
                <div className="h-12" />
              )}
              <p className="border-t border-slate-800 pt-1 font-bold text-slate-900">{s.name}</p>
              {s.designation ? <p className="text-slate-700">{s.designation}</p> : null}
              {s.degree ? <p className="text-[11px] text-slate-600">{s.degree}</p> : null}
            </div>
          ))}
        </section>
      ) : null}

      {!hasCustomPad ? (
        <footer className="mt-8 border-t border-slate-300 pt-2 text-center text-[11px] text-slate-600">
          {c.disclaimer ? <p>{c.disclaimer}</p> : null}
          {c.footerText ? <p>{c.footerText}</p> : null}
          {theme.footerText ? <p>{theme.footerText}</p> : null}
        </footer>
      ) : null}
    </article>
  );
}
