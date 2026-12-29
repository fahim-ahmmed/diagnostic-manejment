// ইভেন্ট হ্যান্ডলার: appointment.created, lab.report_approved। কখনো throw করে না। register.js থেকে লোড হয়।
// ভারী (ডাটাবেস/মডেল) মডিউল ইচ্ছা করেই ভেতরে dynamic import: এই ফাইল লোড হলে mongoose টানে না,
// তাই emit() ব্যবহারকারী ইউনিট টেস্টগুলো ডাটাবেস ছাড়াই চলে।
import { on } from "../events/index.js";
import { getProvider } from "./providers/index.js";
import { buildAppointmentSms, buildReportReadySms } from "./events-build.js";

async function deliver(payload, build, pick) {
  try {
    const ctx = payload?.ctx;
    if (!ctx?.clinicId) return;
    // ক্লিনিকে SMS মডিউল বন্ধ থাকলে কিছুই করি না
    if (ctx.clinic?.modules?.sms !== true) return;

    const [{ connectDB }, { loadSmsSettings }, { sendSms }] = await Promise.all([
      import("../db/connect.js"),
      import("./settings-service.js"),
      import("./service.js"),
    ]);
    await connectDB();
    const settings = await loadSmsSettings(ctx.clinicId);
    const sms = build(pick(payload), settings);
    if (!sms.ok) return;
    const res = await sendSms(ctx, { ...sms, provider: getProvider(settings) });
    if (!res.ok && !res.duplicate) console.warn(`[sms] ${sms.template} পাঠানো যায়নি: ${res.error}`);
  } catch (err) {
    console.error("[sms] handler error:", err);
  }
}

export function handleAppointmentCreated(payload) {
  return deliver(payload, buildAppointmentSms, (p) => p.appointment);
}

export function handleReportApproved(payload) {
  return deliver(payload, buildReportReadySms, (p) => p.labOrder);
}

on("appointment.created", handleAppointmentCreated);
on("lab.report_approved", handleReportApproved);
