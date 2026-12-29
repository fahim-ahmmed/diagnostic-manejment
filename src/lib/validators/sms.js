import { z } from "zod";
import { PROVIDER_NAMES } from "../sms/settings.js";
import { TEMPLATE_KEYS, validateTemplateText } from "../sms/render.js";

const templateSchema = z
  .object({
    enabled: z.boolean(),
    text: z.string().trim().min(1, "টেমপ্লেট ফাঁকা রাখা যাবে না").max(640, "টেমপ্লেট খুব বড় (সর্বোচ্চ ৬৪০ অক্ষর)"),
  })
  .superRefine((t, ctx) => {
    const v = validateTemplateText(t.text);
    if (!v.ok) ctx.addIssue({ code: "custom", message: v.message, path: ["text"] });
  });

const templatesShape = Object.fromEntries(TEMPLATE_KEYS.map((k) => [k, templateSchema.optional()]));

export const smsSettingsSchema = z
  .object({
    provider: z.enum(PROVIDER_NAMES),
    senderId: z.string().trim().max(20, "Sender ID ২০ অক্ষরের বেশি হবে না"),
    // undefined = অপরিবর্তিত, "" নয়: মুছতে clearSecret ব্যবহার করুন
    secret: z.string().trim().min(1).max(200).optional(),
    clearSecret: z.boolean().optional(),
    templates: z.object(templatesShape).strict().optional(),
  })
  .partial();

export const smsLogQuerySchema = z.object({
  status: z.enum(["queued", "sent", "failed"]).optional(),
  template: z.string().trim().max(40).optional(),
  to: z.string().trim().max(20).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});

export const dueReminderSchema = z.object({
  invoiceId: z.string().regex(/^[a-f0-9]{24}$/i, "ইনভয়েস ID ঠিক নয়"),
});

export const topUpSchema = z.object({
  clinicId: z.string().regex(/^[a-f0-9]{24}$/i, "ক্লিনিক ID ঠিক নয়"),
  amount: z.number().int("পূর্ণসংখ্যা দিন").min(1).max(1_000_000),
  note: z.string().trim().max(200).default(""),
});
