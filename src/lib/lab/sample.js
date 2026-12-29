// নমুনার বারকোড/আইডি (Pure): S26-000123 (Code 39 এ বৈধ)
export function formatSampleBarcode(year4, seq) {
  const yy = String(year4).slice(-2).padStart(2, "0");
  return `S${yy}-${String(seq).padStart(6, "0")}`;
}
