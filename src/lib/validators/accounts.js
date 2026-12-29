import { z } from "zod";
import { isValidDateString } from "../catalog/schedule.js";

const date = z.string().refine(isValidDateString, "তারিখ ঠিক নয় (YYYY-MM-DD)");
const paisaPos = z.number().int("পরিমাণ পূর্ণসংখ্যা (পয়সায়) হতে হবে").min(1, "পরিমাণ শূন্যের বেশি হতে হবে").max(1_000_000_000);
const METHODS = ["cash", "bkash", "nagad", "card", "bank"];

export const expenseSchema = z.object({
  category: z.string().trim().min(1, "ক্যাটাগরি বাছুন").max(40),
  amount: paisaPos,
  method: z.enum(METHODS).default("cash"),
  date,
  note: z.string().trim().max(300).default(""),
});
export const expenseUpdateSchema = expenseSchema.partial();

export const expenseQuery = z.object({
  from: date.optional(),
  to: date.optional(),
  category: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

export const accountsSettingsSchema = z
  .object({ expenseCategories: z.array(z.string().trim().max(40)).min(1, "অন্তত একটা ক্যাটাগরি রাখুন").max(30) })
  .partial()
  .strict();

export const closeCashSchema = z.object({
  date,
  counterId: z.string().trim().min(1).max(60),
  counted: z.number().int().min(0).max(1_000_000_000),
  note: z.string().trim().max(300).default(""),
});

export const reopenSchema = z.object({ reason: z.string().trim().min(5, "কারণ লিখুন (কমপক্ষে ৫ অক্ষর)").max(300) });

export const reconRunSchema = z.object({ date: date.optional() });
export const reconReasonSchema = z.object({ reason: z.string().trim().min(5, "কারণ লিখুন (কমপক্ষে ৫ অক্ষর)").max(500) });

export const reportQuery = z.object({
  from: date.optional(),
  to: date.optional(),
  granularity: z.enum(["daily", "monthly", "yearly"]).default("monthly"),
  format: z.enum(["json", "csv"]).default("json"),
});
