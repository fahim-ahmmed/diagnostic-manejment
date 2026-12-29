// CSV এক্সপোর্টের রিপোর্ট সংজ্ঞা (Pure): রিপোর্ট নাম → { header, rows(report) }
import { paisaToTakaString } from "../money.js";

export const METHOD_LABELS = { cash: "ক্যাশ", bkash: "bKash", nagad: "Nagad", card: "কার্ড", bank: "ব্যাংক" };

export const REPORTS = {
  daily: {
    label: "দৈনিক আয়",
    header: ["তারিখ", "নিট আয় (টাকা)"],
    rows: (r) => r.dailyIncome.map((d) => [d.date, paisaToTakaString(d.income)]),
  },
  methods: {
    label: "পেমেন্ট মাধ্যম",
    header: ["মাধ্যম", "নিট (টাকা)", "লেনদেন সংখ্যা"],
    rows: (r) => r.methods.map((m) => [METHOD_LABELS[m.method] || m.method, paisaToTakaString(m.total), m.count]),
  },
  tests: {
    label: "সর্বাধিক টেস্ট",
    header: ["কোড", "টেস্ট", "সংখ্যা", "আয় (টাকা, সরাসরি টেস্ট)"],
    rows: (r) => r.topTests.map((t) => [t.code, t.name, t.count, paisaToTakaString(t.revenue)]),
  },
  doctors: {
    label: "ডাক্তার অনুযায়ী",
    header: ["ডাক্তার", "রোগী", "সিরিয়াল", "ভিজিট ফি (টাকা)"],
    rows: (r) => r.doctors.map((d) => [d.name, d.patients, d.appointments, paisaToTakaString(d.income)]),
  },
  newreturning: {
    label: "নতুন বনাম পুরনো রোগী",
    header: ["তারিখ", "নতুন", "পুরনো"],
    rows: (r) => r.newVsReturning.map((d) => [d.date, d.new, d.returning]),
  },
};

export const REPORT_KEYS = Object.keys(REPORTS);
