import { z } from "zod";
import { SUBSCRIPTION_METHODS } from "../models/SubscriptionPayment.js";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "তারিখ YYYY-MM-DD ফরম্যাটে দিন");

// amount সবসময় পয়সায় (পূর্ণসংখ্যা)। UI taka -> paisa রূপান্তর করে পাঠায় (money.js takaToPaisa)।
export const recordPaymentSchema = z
  .object({
    amount: z.number().int("টাকা পয়সায় পূর্ণসংখ্যা হতে হবে").min(0).max(100_000_000_00),
    method: z.enum(SUBSCRIPTION_METHODS),
    months: z.number().int().min(1).max(36).optional(),
    periodStart: dateStr.optional(),
    periodEnd: dateStr.optional(),
    txnRef: z.string().trim().max(100).optional().default(""),
    note: z.string().trim().max(500).optional().default(""),
    reactivate: z.boolean().optional().default(false), // স্থগিত ক্লিনিক এই পেমেন্টে আবার চালু হবে কিনা
  })
  .strict()
  .superRefine((v, ctx) => {
    const hasStart = !!v.periodStart;
    const hasEnd = !!v.periodEnd;
    if (hasStart !== hasEnd) {
      ctx.addIssue({ code: "custom", path: ["periodEnd"], message: "পিরিয়ডের শুরু ও শেষ দুটোই দিন (অথবা শুধু মাস)" });
    }
    if (!hasStart && v.months === undefined) {
      ctx.addIssue({ code: "custom", path: ["months"], message: "কত মাসের জন্য নবায়ন তা দিন" });
    }
    if (v.amount === 0 && !v.note) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "০ টাকার নবায়নে কারণ লিখুন (নোট)" });
    }
  });

export const suspendSchema = z.object({ reason: z.string().trim().min(3, "কারণ লিখুন").max(300) }).strict();
export const reactivateSchema = z.object({ note: z.string().trim().max(300).optional().default("") }).strict();

export const listQuerySchema = z.object({
  filter: z.enum(["all", "upcoming", "overdue", "grace", "expired", "suspended", "no_expiry"]).catch("all"),
  q: z.string().trim().max(100).catch(""),
  days: z.coerce.number().int().min(1).max(90).catch(15),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
