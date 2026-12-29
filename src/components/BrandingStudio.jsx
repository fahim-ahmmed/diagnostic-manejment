"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ImageField from "@/components/ImageField.jsx";
import { apiFetch } from "@/lib/client-api.js";

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15";

export default function BrandingStudio({ clinicName, initial }) {
  const router = useRouter();
  const [contact, setContact] = useState({ phone: "", email: "", address: "", ...initial.contact });
  const [theme, setTheme] = useState({
    logo: "",
    invoicePadImage: "",
    invoicePadTopMm: 42,
    invoicePadBottomMm: 22,
    reportPadImage: "",
    reportPadTopMm: 45,
    reportPadBottomMm: 25,
    primaryColor: "#0f766e",
    billTitle: "BILLCASH Bill",
    counterName: "OPD COUNTER",
    signatoryLabel: "Authorised Signatory",
    workingHour: "Working Hour: 7:00 am to 11:00 pm",
    noteBn: "বি.দ্রঃ পরীক্ষা করার আগে রোগীর নাম, বয়স, ডাক্তারের নাম, পুরুষ/মহিলা ইত্যাদি তথ্য সঠিক আছে কিনা দেখে নিন।",
    noteEn: "N.B.: Please check all the information printed here is correct.",
    onlineReportInfo: "",
    ...initial.theme,
  });
  const [printSize, setPrintSize] = useState(initial.settings?.printSize || "A4");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const setT = (k) => (v) => setTheme((t) => ({ ...t, [k]: v }));

  async function onSave(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    const r = await apiFetch("/api/v1/settings", {
      method: "PATCH",
      body: {
        contact: { phone: contact.phone || "", email: contact.email || "", address: contact.address || "" },
        theme: {
          logo: theme.logo || "",
          invoicePadImage: theme.invoicePadImage || "",
          invoicePadTopMm: Number(theme.invoicePadTopMm) || 0,
          invoicePadBottomMm: Number(theme.invoicePadBottomMm) || 0,
          reportPadImage: theme.reportPadImage || "",
          reportPadTopMm: Number(theme.reportPadTopMm) || 0,
          reportPadBottomMm: Number(theme.reportPadBottomMm) || 0,
          primaryColor: theme.primaryColor || "#0f766e",
          billTitle: theme.billTitle || "",
          counterName: theme.counterName || "",
          signatoryLabel: theme.signatoryLabel || "",
          workingHour: theme.workingHour || "",
          noteBn: theme.noteBn || "",
          noteEn: theme.noteEn || "",
          onlineReportInfo: theme.onlineReportInfo || "",
          footerText: theme.noteBn || "",
        },
        settings: { printSize },
      },
    });
    setSaving(false);
    if (!r.ok) {
      setError(r.error || "সেভ করা যায়নি");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* বাম কলাম: ম্যানেজার যা যা ফিলাপ করবে */}
      <form onSubmit={onSave} className="flex flex-col gap-5 xl:col-span-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">১. ক্লিনিকের লোগো (সব জায়গায় + Favicon)</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            এই লোগোটি ব্রাউজারের ট্যাব (Favicon), সাইডবার, লগইন পেজ এবং প্রতিটি বিল ও রিপোর্টের উপরের বাম কোণায় বসবে।
          </p>
          <div className="mt-3">
            <ImageField label="ক্লিনিকের লোগো" value={theme.logo} onChange={setT("logo")} maxKB={200} hint="PNG / JPG (২০০KB এর নিচে)" />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">২. বিল / মানি রিসিপ্টের তথ্য (যা যা প্রিন্ট হবে)</h2>
          <p className="mt-0.5 text-xs text-slate-500">যে ঘরগুলো পূরণ করবেন শুধু সেগুলোই বিলে দেখাবে।</p>
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>বিলের শিরোনাম (Bill Title)</span>
              <input className={inputCls} value={theme.billTitle} onChange={(e) => setT("billTitle")(e.target.value)} placeholder="BILLCASH Bill" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>ব্রাঞ্চ / কাউন্টারের নাম (Entrysite Name)</span>
              <input className={inputCls} value={theme.counterName} onChange={(e) => setT("counterName")(e.target.value)} placeholder="যেমন: Khulna_OPD COUNTER" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>স্বাক্ষরকারীর পদবি (Signatory)</span>
              <input className={inputCls} value={theme.signatoryLabel} onChange={(e) => setT("signatoryLabel")(e.target.value)} placeholder="Authorised Signatory" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>কর্মঘণ্টা (Working Hour)</span>
              <input className={inputCls} value={theme.workingHour} onChange={(e) => setT("workingHour")(e.target.value)} placeholder="Working Hour: 7:00 am to 11:00 pm" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>ক্লিনিকের ফোন</span>
              <input className={inputCls} value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} placeholder="01711-000000" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>কাগজের সাইজ</span>
              <select className={inputCls} value={printSize} onChange={(e) => setPrintSize(e.target.value)}>
                <option value="A4">A4 (ফুল পেজ)</option>
                <option value="A5">A5 (হাফ পেজ)</option>
                <option value="thermal80">থার্মাল ৮০mm</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
              <span>ক্লিনিকের ঠিকানা</span>
              <input className={inputCls} value={contact.address} onChange={(e) => setContact((c) => ({ ...c, address: e.target.value }))} placeholder="যেমন: সদর রোড, খুলনা, বাংলাদেশ" />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">৩. বিলের নিচের নোট ও অনলাইন রিপোর্ট তথ্য</h2>
          <div className="mt-3 flex flex-col gap-3.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>বি.দ্রঃ (বাংলা নোট)</span>
              <textarea
                rows={2}
                className={inputCls}
                value={theme.noteBn}
                onChange={(e) => setT("noteBn")(e.target.value)}
                placeholder="বি.দ্রঃ পরীক্ষা করার আগে রোগীর নাম, বয়স, ডাক্তারের নাম ইত্যাদি তথ্য সঠিক আছে কিনা দেখে নিন।"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>N.B. (ইংরেজি নোট)</span>
              <input
                className={inputCls}
                value={theme.noteEn}
                onChange={(e) => setT("noteEn")(e.target.value)}
                placeholder="N.B.: Please check all the information printed here is correct."
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>অনলাইন রিপোর্ট দেখার নির্দেশনা (ঐচ্ছিক)</span>
              <textarea
                rows={2}
                className={inputCls}
                value={theme.onlineReportInfo}
                onChange={(e) => setT("onlineReportInfo")(e.target.value)}
                placeholder="যেমন: অনলাইনে রিপোর্ট দেখতে ভিজিট করুন: yourclinic.com --> Patient Portal --> UHID No. ও মোবাইল নম্বর দিন।"
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">৪. নিজস্ব প্যাডের সম্পূর্ণ ছবি (ঐচ্ছিক)</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            নিজস্ব ছাপা প্যাডের ছবি থাকলে এখানে দিতে পারেন—না দিলে ডানপাশের স্ট্যান্ডার্ড প্রফেশনাল ডিজাইনেই প্রিন্ট হবে।
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <ImageField label="বিল প্যাডের ছবি (ঐচ্ছিক)" value={theme.invoicePadImage} onChange={setT("invoicePadImage")} maxKB={1400} hint="১.৪MB এর নিচে" />
            <ImageField label="ল্যাব রিপোর্ট প্যাডের ছবি (ঐচ্ছিক)" value={theme.reportPadImage} onChange={setT("reportPadImage")} maxKB={1400} hint="১.৪MB এর নিচে" />
          </div>
        </section>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        ) : null}
        {saved ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            ✓ লোগো ও প্যাড ডিজাইন সফলভাবে সেভ হয়েছে!
          </div>
        ) : null}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
        >
          {saving ? "সেভ হচ্ছে..." : "প্যাড ডিজাইন ও লোগো সেভ করুন"}
        </button>
      </form>

      {/* ডান কলাম: হুবহু Popular Diagnostic Centre স্টাইল লাইভ প্রিভিউ */}
      <div className="xl:col-span-6">
        <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">লাইভ মানি রিসিপ্ট প্রিভিউ ({printSize})</span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">Standard Pro Layout</span>
          </div>

          <div className="mx-auto rounded border border-slate-300 bg-white p-5 font-sans text-[10px] leading-snug text-black shadow-inner">
            {/* উপরের লোগো */}
            <div className="flex items-center justify-between border-b border-slate-700 pb-2">
              <div className="flex items-center gap-2.5">
                {theme.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={theme.logo} alt={clinicName} className="h-12 w-auto max-w-[110px] object-contain" />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded bg-emerald-700 text-xs font-bold text-white">
                    LOGO
                  </div>
                )}
                <div>
                  <div className="text-sm font-extrabold tracking-tight text-slate-900">{clinicName}</div>
                  {contact.address ? <div className="text-[9px] text-slate-600">{contact.address}</div> : null}
                  {contact.phone ? <div className="text-[9px] font-semibold text-slate-700">Phone: {contact.phone}</div> : null}
                </div>
              </div>
              <div className="self-end text-[9px] font-bold uppercase tracking-wide text-slate-800">CUSTOMER COPY</div>
            </div>

            {/* বিলের শিরোনাম */}
            <div className="py-1.5 text-center text-xs font-bold text-slate-900">
              {theme.billTitle || "BILLCASH Bill"}
            </div>

            {/* ২-কলাম রোগী ও বিলের তথ্য + বারকোড */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 pb-2 text-[9.5px]">
              <div className="space-y-0.5">
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Bill No</strong><span>:</span><strong className="font-mono">INV-2026/4064</strong></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>UHID</strong><span>:</span><span className="font-mono">600106442</span></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Patient Name</strong><span>:</span><strong>Mrs. Zakia</strong></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Gender/Age</strong><span>:</span><span>Female / 27 Yr</span></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Contact No</strong><span>:</span><strong>01625535178</strong></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Address</strong><span>:</span><span>{contact.address || "Khulna, Bangladesh"}</span></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Referred By</strong><span>:</span><span>Prof. Dr. Shekhar, MBBS</span></div>
                <div className="grid grid-cols-[78px_6px_1fr]"><strong>Report Delivery</strong><span>:</span><strong>14-12-2026 10:00PM</strong></div>
              </div>
              <div className="flex flex-col justify-between">
                <div className="space-y-0.5">
                  <div className="grid grid-cols-[78px_6px_1fr]"><strong>Bill Date Time</strong><span>:</span><span>08/12/2026 9:25PM</span></div>
                  <div className="grid grid-cols-[78px_6px_1fr]"><strong>Payer</strong><span>:</span><span>Cash</span></div>
                  <div className="grid grid-cols-[78px_6px_1fr]"><strong>Presc. Doctor</strong><span>:</span><span>Dr. CMO</span></div>
                  <div className="grid grid-cols-[78px_6px_1fr]"><strong>Lab/RIS No</strong><span>:</span><strong className="font-mono">60167191</strong></div>
                  {theme.counterName ? (
                    <div className="grid grid-cols-[78px_6px_1fr]"><strong>Entrysite Name</strong><span>:</span><span>{theme.counterName}</span></div>
                  ) : null}
                </div>
                <div className="mt-2 font-mono text-base leading-none tracking-[-1px] text-slate-900">
                  ||||||||||||||||||||||||||
                </div>
              </div>
            </div>

            {/* টেস্ট টেবিল */}
            <table className="w-full border-collapse border-y border-slate-800 text-[9.5px]">
              <thead>
                <tr className="border-b border-slate-800 font-bold">
                  <th className="py-1 text-left">Sl.No.</th>
                  <th className="py-1 text-left">Particulars</th>
                  <th className="py-1 text-right">Rate (৳)</th>
                  <th className="py-1 text-right">Total</th>
                  <th className="py-1 text-right">Disc.</th>
                  <th className="py-1 text-right">Net Amt</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-0.5">1</td>
                  <td className="py-0.5">Hb Electrophoresis</td>
                  <td className="py-0.5 text-right">1600.00</td>
                  <td className="py-0.5 text-right">1600.00</td>
                  <td className="py-0.5 text-right">0.00</td>
                  <td className="py-0.5 text-right">1600.00</td>
                </tr>
                <tr>
                  <td className="py-0.5">2</td>
                  <td className="py-0.5">Serum Iron & TIBC</td>
                  <td className="py-0.5 text-right">1400.00</td>
                  <td className="py-0.5 text-right">1400.00</td>
                  <td className="py-0.5 text-right">0.00</td>
                  <td className="py-0.5 text-right">1400.00</td>
                </tr>
                <tr>
                  <td className="py-0.5">3</td>
                  <td className="py-0.5">Serum Ferritin</td>
                  <td className="py-0.5 text-right">1200.00</td>
                  <td className="py-0.5 text-right">1200.00</td>
                  <td className="py-0.5 text-right">0.00</td>
                  <td className="py-0.5 text-right">1200.00</td>
                </tr>
              </tbody>
            </table>

            {/* ডানপাশের টোটাল হিসাব */}
            <div className="mt-1.5 flex justify-end">
              <div className="w-56 space-y-0.5 text-[9.5px]">
                <div className="flex justify-between"><span>Gross Amount</span><strong>4200.00</strong></div>
                <div className="flex justify-between border-t border-slate-400 pt-0.5"><span>Net Amount</span><strong>4200.00</strong></div>
                <div className="flex justify-between border-t border-dashed border-slate-400 pt-0.5"><span>Amt Received (BDT)</span><strong>3000.00</strong></div>
                <div className="flex justify-between border-t border-slate-800 pt-0.5 font-bold"><span>Balance Amount (Due)</span><span>1200.00</span></div>
              </div>
            </div>

            {/* পেমেন্ট ও স্বাক্ষর */}
            <div className="mt-4 flex items-end justify-between text-[9.5px]">
              <div>
                <div>By Cash: 3000.00</div>
                <div className="mt-0.5 font-semibold">Narration: DUE - 1200/=</div>
              </div>
              <div className="border-t border-slate-400 pt-1 text-right font-semibold">
                {theme.signatoryLabel || "Authorised Signatory"}
              </div>
            </div>

            {/* নিচের বিঃদ্রঃ, N.B., Working Hour ও অনলাইন রিপোর্ট */}
            <div className="mt-6 space-y-0.5 text-center text-[8.5px] leading-tight text-slate-800">
              {theme.noteBn ? <p className="font-semibold">{theme.noteBn}</p> : null}
              {theme.noteEn ? <p className="font-semibold">{theme.noteEn}</p> : null}
              {theme.workingHour ? <p className="font-bold">({theme.workingHour})</p> : null}
              {theme.onlineReportInfo ? <p>{theme.onlineReportInfo}</p> : null}
            </div>

            {/* একদম নিচের প্রিন্ট মেটা বার */}
            <div className="mt-3 flex justify-between border-t border-slate-700 pt-1 text-[8px] text-slate-700">
              <span>Printed By: Frontdesk</span>
              <span>Prepared By: Staff</span>
              <span>Printed Date: 08/12/2026</span>
              <span>(1/1)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
