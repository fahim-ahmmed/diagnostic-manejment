// একাধিক কপি সাজায়। layout: "two-on-one-page" | "separate-pages"; থার্মালে সবসময় একটার পর একটা (আলাদা পাতা)।
import InvoicePaper from "./InvoicePaper.jsx";

export default function PrintDocument({ views, layout = "two-on-one-page", showSheetFrame = true }) {
  if (!views.length) return null;
  const spec = views[0].spec;
  const separate = layout === "separate-pages" || spec.thermal;
  const marginMm = parseFloat(spec.margin) || 0;
  const contentMm = Math.max(30, spec.widthMm - marginMm * 2);

  return (
    <div className={`inv-sheet ${separate ? "inv-separate" : "inv-two"}`}>
      <style>{`
        @page { size: ${spec.page}; margin: ${spec.margin}; }
        .inv-sheet { width: ${contentMm}mm; max-width: 100%; margin: 0 auto; }
        .inv-copy { break-inside: avoid; page-break-inside: avoid; }
        .inv-separate .inv-copy:not(:last-child) { break-after: page; page-break-after: always; }
        .inv-two .inv-copy + .inv-copy { margin-top: 7mm; padding-top: 7mm; border-top: 1px dashed #111; }
        @media screen {
          .inv-sheet { ${showSheetFrame ? "background:#fff; padding:6mm; box-shadow:0 1px 6px rgba(0,0,0,.18);" : ""} }
          .inv-separate .inv-copy:not(:last-child) { margin-bottom: 10mm; padding-bottom: 10mm; border-bottom: 1px dashed #9ca3af; }
        }
        @media print {
          html, body { background: #fff !important; }
          .inv-sheet { width: 100%; padding: 0; box-shadow: none; }
          /* ড্যাশবোর্ড লেআউটের প্যাডিং ছাপায় বাদ (বিশেষ করে ৮০/৫৮ মিমিতে জায়গা বাঁচাতে) */
          div.mx-auto.max-w-6xl { max-width: none !important; padding: 0 !important; }
        }
      `}</style>
      {views.map((v) => (
        <InvoicePaper key={v.copy} view={v} />
      ))}
    </div>
  );
}
