// বিলিংয়ের স্থির তালিকা (Pure)

export const PAYMENT_METHODS = ["cash", "bkash", "nagad", "card", "bank"];

export const PAYMENT_METHOD_LABELS = {
  cash: "ক্যাশ",
  bkash: "বিকাশ",
  nagad: "নগদ",
  card: "কার্ড",
  bank: "ব্যাংক",
};

export const ITEM_TYPES = ["test", "package", "visit", "service"];

export const ITEM_TYPE_LABELS = {
  test: "টেস্ট",
  package: "প্যাকেজ",
  visit: "ডাক্তার ভিজিট",
  service: "সেবা",
};

export const INVOICE_STATUSES = ["active", "cancelled"];

export const INVOICE_STATUS_LABELS = { active: "সক্রিয়", cancelled: "বাতিল" };

export const PRINT_COPY_TYPES = ["customer", "office"];

export const COPY_LABELS_DEFAULT = { customer: "গ্রাহক কপি", office: "অফিস কপি" };

export const COPY_LAYOUTS = ["two-on-one-page", "separate-pages"];

export const COPY_LAYOUT_LABELS = {
  "two-on-one-page": "এক পাতায় দুই কপি",
  "separate-pages": "আলাদা পাতায় প্রতি কপি",
};

// ইনভয়েসের বিক্রয় অঙ্কের উপরসীমা (পয়সায়): ১০০ কোটি টাকা। percentOf এর পূর্ণসংখ্যা গণিত নিরাপদ রাখে।
export const MAX_AMOUNT_PAISA = 100_000_000_000;
export const MAX_QTY = 1000;
