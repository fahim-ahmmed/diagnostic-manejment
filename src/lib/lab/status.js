// ল্যাব অর্ডারের অবস্থা ও পরিবর্তনের নিয়ম (Pure)
export const LAB_STATUSES = ["ordered", "sample_collected", "processing", "result_entered", "approved", "delivered"];

export const LAB_STATUS_LABELS = {
  ordered: "অর্ডার হয়েছে",
  sample_collected: "নমুনা নেওয়া হয়েছে",
  processing: "প্রক্রিয়াধীন",
  result_entered: "অনুমোদনের অপেক্ষায়",
  approved: "অনুমোদিত",
  delivered: "রিপোর্ট দেওয়া হয়েছে",
};

const TRANSITIONS = {
  ordered: ["sample_collected"],
  sample_collected: ["processing", "result_entered"],
  processing: ["result_entered"],
  result_entered: ["approved", "processing"], // processing = ফলাফল সংশোধনের জন্য ফেরত
  approved: ["delivered", "result_entered"],  // result_entered = সংশোধনের জন্য খোলা (reopen)
  delivered: ["result_entered"],              // রিপোর্ট দেওয়ার পরেও সংশোধন (reopen), কারণসহ
};

export function canTransition(from, to) {
  return (TRANSITIONS[from] ?? []).includes(to);
}

/** ফলাফল এন্ট্রি/খসড়া সংরক্ষণ করা যায় কোন অবস্থায় */
export function canEnterResults(status) {
  return ["sample_collected", "processing", "result_entered"].includes(status);
}

/** অনুমোদিত রিপোর্ট আছে (ছাপা/দেওয়া যায়) */
export function hasApprovedReport(order) {
  return (order?.currentVersion ?? 0) > 0;
}

export function isOpen(status) {
  return status !== "delivered";
}
