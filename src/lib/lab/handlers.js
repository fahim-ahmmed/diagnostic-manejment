import { on } from "../events/index.js";
import { createOrdersFromInvoice } from "./service.js";
import { connectDB } from "../db/connect.js";

// ইনভয়েস তৈরি হলে ল্যাব অর্ডার (শুধু lab মডিউল চালু থাকলে)। কখনো throw করে না।
on("invoice.created", async ({ ctx, invoice }) => {
  try {
    if (!ctx?.clinic?.modules?.lab) return;
    await connectDB();
    await createOrdersFromInvoice(ctx.clinicId, invoice);
  } catch (err) {
    console.error("[lab] invoice.created হ্যান্ডলার ব্যর্থ:", err);
  }
});
