import { getModuleSettings, saveModuleSettings } from "../settings/module-settings.js";

export const LAB_SETTINGS_DEFAULTS = {
  requireSeparateApprover: true, // যিনি ফলাফল লিখেছেন তিনি অনুমোদন করতে পারবেন না
  blockReportIfDue: false,       // true হলে বাকি থাকা ইনভয়েসের রিপোর্ট দেওয়ার আগে লাল সতর্কতা ও নিশ্চিতকরণ
  allowManualOrders: true,       // ইনভয়েস ছাড়া হাতে অর্ডার (বিলিং চালু হলে বন্ধ রাখাই ভালো)
};

export const getLabSettings = (clinicId) => getModuleSettings(clinicId, "lab", LAB_SETTINGS_DEFAULTS);
export const saveLabSettings = (ctx, values) => saveModuleSettings(ctx, "lab", values);
