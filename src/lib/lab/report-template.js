import { registerTemplateDefault } from "../templates/registry.js";

// ল্যাব রিপোর্টের ডিফল্ট টেমপ্লেট (DocTemplate type: labReport)
export const LAB_REPORT_DEFAULT = {
  title: "ল্যাব রিপোর্ট",
  paper: "A4",
  showLogo: true,
  showPatientNo: true,
  showAge: true,
  showGender: true,
  showPhone: false,
  showInvoiceNo: true,
  showSampleInfo: true,
  showRange: true,
  showUnit: true,
  showFlag: true,
  showVerifyCode: true,
  pageBreakPerTest: false,
  headerText: "",
  footerText: "",
  disclaimer: "এই রিপোর্ট রোগ নির্ণয়ের জন্য একা যথেষ্ট নয়, চিকিৎসকের পরামর্শ নিন।",
  signatories: [], // [{ id, name, designation, degree, signature, testCodes }]
};

registerTemplateDefault("labReport", LAB_REPORT_DEFAULT);
