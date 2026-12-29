// এক কপি ইনভয়েস (হুক নেই, তাই সার্ভার ও ক্লায়েন্ট দুই জায়গাতেই চলে; প্রিভিউতেও এটাই ব্যবহার হয়)।
// ডেটা আসে buildInvoiceView() থেকে। রং/ফন্ট ডাইনামিক, তাই ইনলাইন স্টাইল।
import { code128Bars } from "@/lib/billing/barcode.js";
import { qrMatrix, qrPath } from "@/lib/billing/qr.js";

function Barcode({ text }) {
  const bars = code128Bars(text);
  if (!bars) return null;
  const quiet = 10;
  let x = quiet;
  const rects = [];
  bars.widths.forEach((w, i) => {
    if (i % 2 === 0) rects.push(<rect key={i} x={x} y="0" width={w} height="1" fill="#000" />);
    x += w;
  });
  return (
    <div style={{ textAlign: "center", marginTop: 6 }}>
      <svg
        viewBox={`0 0 ${bars.modules + quiet * 2} 1`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        style={{ width: "100%", maxWidth: 220, height: 32 }}
        role="img"
        aria-label={text}
      >
        {rects}
      </svg>
      <div style={{ fontSize: "0.8em", letterSpacing: 1, fontFamily: "monospace" }}>{text}</div>
    </div>
  );
}

function Qr({ text }) {
  const m = qrMatrix(text);
  if (!m) return null;
  const { d, viewBox } = qrPath(m, 2);
  return (
    <svg viewBox={`0 0 ${viewBox} ${viewBox}`} shapeRendering="crispEdges" style={{ width: 72, height: 72 }} role="img" aria-label={text}>
      <rect width={viewBox} height={viewBox} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

function Watermark({ text, top, color }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top,
        textAlign: "center",
        transform: "rotate(-24deg)",
        fontSize: "3.2em",
        fontWeight: 800,
        letterSpacing: 4,
        color,
        opacity: 0.16,
        pointerEvents: "none",
        userSelect: "none",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {text}
    </div>
  );
}

export default function InvoicePaper({ view }) {
  const v = view;
  const { primaryColor, fontSize, tableStyle } = v.style;
  const narrow = v.spec.narrow;
  const L = v.labels;
  const line = "1px solid #9ca3af";

  const th = {
    textAlign: "left",
    padding: "4px 6px",
    fontWeight: 600,
    ...(tableStyle === "grid" ? { border: "1px solid #4b5563" } : {}),
    ...(tableStyle === "lines" ? { borderBottom: `2px solid ${primaryColor}` } : {}),
    ...(tableStyle === "striped" ? { background: primaryColor, color: "#fff" } : {}),
    ...(tableStyle === "plain" ? { borderBottom: "1px dashed #000" } : {}),
  };
  const td = (i) => ({
    padding: "4px 6px",
    verticalAlign: "top",
    ...(tableStyle === "grid" ? { border: "1px solid #6b7280" } : {}),
    ...(tableStyle === "lines" ? { borderBottom: "1px solid #d1d5db" } : {}),
    ...(tableStyle === "striped" ? { background: i % 2 ? "#f3f4f6" : "transparent" } : {}),
    ...(tableStyle === "plain" ? { borderBottom: "1px dashed #bbb" } : {}),
  });

  const hasHeaderBlock = v.header.nameBn || v.header.nameEn;

  const hasPad = !!v.pad?.image && !narrow;
  return (
    <section
      className="inv-copy"
      style={{
        position: "relative",
        fontSize,
        lineHeight: 1.45,
        color: "#111",
        background: "#fff",
        minHeight: hasPad ? (v.paper === "A5" ? "200mm" : "280mm") : undefined,
        paddingTop: hasPad ? `${v.pad.topMm}mm` : undefined,
        paddingBottom: hasPad ? `${v.pad.bottomMm}mm` : undefined,
        paddingLeft: hasPad ? "12mm" : undefined,
        paddingRight: hasPad ? "12mm" : undefined,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {hasPad ? <img src={v.pad.image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", zIndex: 0, pointerEvents: "none" }} /> : null}
      <div style={{ position: "relative", zIndex: 1 }}>
      {v.isDuplicate ? <Watermark text={L.duplicate} top="28%" color="#111" /> : null}
      {v.cancelled ? <Watermark text={L.cancelled} top={v.isDuplicate ? "52%" : "34%"} color="#b91c1c" /> : null}

      {/* হেডার */}
      {!hasPad ? (
      <header
        style={{
          display: "flex",
          flexDirection: narrow ? "column" : "row",
          alignItems: "center",
          gap: narrow ? 4 : 12,
          textAlign: narrow ? "center" : "left",
          paddingBottom: 8,
          borderBottom: `2px solid ${primaryColor}`,
        }}
      >
        {v.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.logo} alt="" style={{ height: narrow ? 40 : 56, maxWidth: narrow ? "60%" : 140, objectFit: "contain" }} />
        ) : null}
        <div style={{ flex: 1 }}>
          {hasHeaderBlock ? (
            <p style={{ margin: 0, fontSize: "1.45em", fontWeight: 700, color: primaryColor, lineHeight: 1.2 }}>
              {v.header.nameBn}
            </p>
          ) : null}
          {v.header.nameEn ? <p style={{ margin: 0, fontWeight: 600 }}>{v.header.nameEn}</p> : null}
          {v.header.tagline ? <p style={{ margin: 0, fontStyle: "italic", fontSize: "0.9em" }}>{v.header.tagline}</p> : null}
          {v.header.address ? <p style={{ margin: 0, fontSize: "0.88em" }}>{v.header.address}</p> : null}
          {v.header.phones.length || v.header.email ? (
            <p style={{ margin: 0, fontSize: "0.88em" }}>
              {v.header.phones.length ? `ফোন: ${v.header.phones.join(", ")}` : ""}
              {v.header.phones.length && v.header.email ? " | " : ""}
              {v.header.email}
            </p>
          ) : null}
          {v.header.registration ? <p style={{ margin: 0, fontSize: "0.82em" }}>{v.header.registration}</p> : null}
          {v.header.headerText ? <p style={{ margin: 0, fontSize: "0.82em" }}>{v.header.headerText}</p> : null}
        </div>
      </header>
      ) : null}

      {/* শিরোনাম + কপির নাম */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "8px 0", gap: 8 }}>
        <p style={{ margin: 0, fontSize: "1.2em", fontWeight: 700 }}>{v.title}</p>
        <p
          style={{
            margin: 0,
            border: `1px solid ${primaryColor}`,
            color: primaryColor,
            borderRadius: 3,
            padding: "1px 8px",
            fontSize: "0.85em",
            fontWeight: 600,
            whiteSpace: "nowrap",
          }}
        >
          {v.copyLabel}
        </p>
      </div>

      {/* মেটা ও রোগী */}
      <div style={{ display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: narrow ? 4 : 16, marginBottom: 8 }}>
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 8, rowGap: 1 }}>
          {v.meta.map((m) => (
            <div key={m.label} style={{ display: "contents" }}>
              <dt style={{ color: "#4b5563" }}>{m.label}:</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{m.value}</dd>
            </div>
          ))}
        </dl>
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 8, rowGap: 1 }}>
          {v.patient.map((m) => (
            <div key={m.label} style={{ display: "contents" }}>
              <dt style={{ color: "#4b5563" }}>{m.label}:</dt>
              <dd style={{ margin: 0 }}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* আইটেম */}
      {narrow ? (
        <div style={{ borderTop: "1px dashed #000", borderBottom: "1px dashed #000", padding: "4px 0" }}>
          {v.rows.map((r, i) => (
            <div key={i} style={{ padding: "2px 0" }}>
              <div style={{ fontWeight: 600 }}>{r.name}</div>
              {r.includes.length ? <div style={{ fontSize: "0.82em", color: "#374151" }}>{r.includes.join(", ")}</div> : null}
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.92em" }}>
                <span>{r.qty} × {r.unitPrice}</span>
                <span>{r.amount}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={th}>{L.item}</th>
              <th style={{ ...th, textAlign: "right", width: "9%" }}>{L.qty}</th>
              <th style={{ ...th, textAlign: "right", width: "17%" }}>{L.unitPrice}</th>
              <th style={{ ...th, textAlign: "right", width: "19%" }}>{L.amount}</th>
            </tr>
          </thead>
          <tbody>
            {v.rows.map((r, i) => (
              <tr key={i}>
                <td style={td(i)}>
                  {r.name}
                  {r.includes.length ? <div style={{ fontSize: "0.82em", color: "#4b5563" }}>অন্তর্ভুক্ত: {r.includes.join(", ")}</div> : null}
                </td>
                <td style={{ ...td(i), textAlign: "right" }}>{r.qty}</td>
                <td style={{ ...td(i), textAlign: "right" }}>{r.unitPrice}</td>
                <td style={{ ...td(i), textAlign: "right" }}>{r.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* মোট */}
      <div style={{ display: "flex", justifyContent: narrow ? "stretch" : "flex-end", marginTop: 6 }}>
        <dl style={{ margin: 0, width: narrow ? "100%" : "52%", display: "grid", gridTemplateColumns: "1fr auto", columnGap: 12, rowGap: 1 }}>
          {v.totals.map((t) => (
            <div key={t.key} style={{ display: "contents" }}>
              <dt style={{ fontWeight: t.strong ? 700 : 400, borderTop: t.key === "total" ? line : "none", paddingTop: t.key === "total" ? 2 : 0 }}>{t.label}</dt>
              <dd style={{ margin: 0, textAlign: "right", fontWeight: t.strong ? 700 : 400, fontSize: t.key === "total" ? "1.1em" : "1em", borderTop: t.key === "total" ? line : "none", paddingTop: t.key === "total" ? 2 : 0 }}>{t.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {v.payments.length ? (
        <p style={{ margin: "6px 0 0", fontSize: "0.9em" }}>
          <span style={{ color: "#4b5563" }}>{L.paymentMethod}: </span>
          {v.payments.map((p) => `${p.label} ${p.value}`).join(", ")}
        </p>
      ) : null}

      {/* শুধু অফিস কপি */}
      {v.office.length ? (
        <dl
          style={{
            margin: "8px 0 0",
            padding: "4px 6px",
            border: "1px dashed #6b7280",
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            columnGap: 8,
            fontSize: "0.9em",
          }}
        >
          {v.office.map((o) => (
            <div key={o.label} style={{ display: "contents" }}>
              <dt style={{ color: "#4b5563" }}>{o.label}:</dt>
              <dd style={{ margin: 0 }}>{o.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {v.notes ? <p style={{ margin: "8px 0 0", fontSize: "0.85em", whiteSpace: "pre-line" }}>{v.notes}</p> : null}

      {v.signature ? (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: narrow ? 14 : 28 }}>
          <div style={{ borderTop: "1px solid #111", minWidth: narrow ? "60%" : 140, textAlign: "center", fontSize: "0.85em", paddingTop: 2 }}>
            {v.signature.label}
          </div>
        </div>
      ) : null}

      {v.barcode || v.qr ? (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, marginTop: 8 }}>
          {v.barcode ? <div style={{ flex: 1, minWidth: 0 }}><Barcode text={v.barcode} /></div> : null}
          {v.qr ? <Qr text={v.qr} /> : null}
        </div>
      ) : null}

      <footer style={{ textAlign: "center", marginTop: 8, paddingTop: 4, borderTop: "1px dashed #6b7280", fontSize: "0.85em" }}>
        {v.thankYou ? <p style={{ margin: 0, fontWeight: 600 }}>{v.thankYou}</p> : null}
        {v.footerText ? <p style={{ margin: 0 }}>{v.footerText}</p> : null}
      </footer>
    </div>
    </section>
  );
}
