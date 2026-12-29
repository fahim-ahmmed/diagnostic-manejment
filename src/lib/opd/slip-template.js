import { registerTemplateDefault } from "../templates/registry.js";

// সিরিয়াল স্লিপের ডিফল্ট কনফিগ (ফেজ ৪ এর টেমপ্লেট সিস্টেমের মতোই DocTemplate এ সেভ করা যাবে)
registerTemplateDefault("appointmentSlip", {
  title: "সিরিয়াল স্লিপ",
  showLogo: true,
  showPatientNo: true,
  showPhone: true,
  showFee: true,
  showDoctorDegrees: true,
  footerNote: "",
});
