import { z } from "zod";
import { isValidDateString } from "../catalog/schedule.js";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "ID ঠিক নয়");
const percent = z
  .number({ invalid_type_error: "শতাংশ সংখ্যা হতে হবে" })
  .min(0, "শতাংশ ০ এর কম হতে পারে না")
  .max(100, "শতাংশ ১০০ এর বেশি হতে পারে না")
  .refine((p) => Math.abs(p * 100 - Math.round(p * 100)) < 1e-6, "শতাংশে সর্বোচ্চ ২ দশমিক ঘর");
const paisa = z.number().int("পরিমাণ পূর্ণসংখ্যা (পয়সায়) হতে হবে").min(0).max(100_000_000);
const date = z.string().refine(isValidDateString, "তারিখ ঠিক নয় (YYYY-MM-DD)");
const METHODS = ["cash", "bkash", "nagad", "card", "bank"];

const unique = (arr, key) => new Set(arr.map((x) => x[key])).size === arr.length;

export const commissionRuleSchema = z
  .object({
    defaultPercent: percent.default(0),
    byCategory: z.array(z.object({ category: z.string().trim().min(1).max(60), percent })).max(100).default([]),
    byTest: z.array(z.object({ testId: objectId, percent })).max(1000).default([]),
    flat: z.array(z.object({ testId: objectId, amount: paisa })).max(1000).default([]),
  })
  .superRefine((r, ctx) => {
    if (!unique(r.byCategory, "category")) ctx.addIssue({ code: "custom", message: "একই ক্যাটাগরি দুবার দেওয়া হয়েছে", path: ["byCategory"] });
    if (!unique(r.byTest, "testId")) ctx.addIssue({ code: "custom", message: "একই টেস্ট দুবার (শতাংশ) দেওয়া হয়েছে", path: ["byTest"] });
    if (!unique(r.flat, "testId")) ctx.addIssue({ code: "custom", message: "একই টেস্ট দুবার (ফ্ল্যাট) দেওয়া হয়েছে", path: ["flat"] });
  });

const referrerBase = z.object({
  name: z.string().trim().min(2, "নাম দিন").max(100),
  phone: z.string().trim().max(30).default(""),
  type: z.enum(["doctor", "agent", "pro"], { message: "ধরন বাছুন" }),
  doctorId: objectId.nullable().optional(),
  active: z.boolean().default(true),
  note: z.string().trim().max(300).default(""),
  commissionRule: commissionRuleSchema.default({}),
});

const doctorRule = (d, ctx) => {
  if (d.doctorId && d.type && d.type !== "doctor") ctx.addIssue({ code: "custom", message: "ডাক্তার লিঙ্ক শুধু ধরন 'ডাক্তার' হলে", path: ["doctorId"] });
};

export const referrerSchema = referrerBase.superRefine(doctorRule);
export const referrerUpdateSchema = referrerBase.partial().superRefine(doctorRule);

export const commissionSettingsSchema = z
  .object({
    commissionOn: z.enum(["gross", "net"]),
    discountBorneBy: z.enum(["clinic", "doctor", "shared"]),
    doctorSharePercent: percent,
  })
  .partial()
  .strict();

export const commissionListQuery = z.object({
  referrerId: objectId.optional(),
  status: z.enum(["due", "paid", "void"]).optional(),
  from: date.optional(),
  to: date.optional(),
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

export const payoutSchema = z.object({
  referrerId: objectId,
  commissionIds: z.array(objectId).min(1, "অন্তত একটা কমিশন বাছুন").max(500),
  recoveries: z.array(z.object({ commissionId: objectId, recoveryId: objectId })).max(500).default([]),
  amount: z.number().int(),
  method: z.enum(METHODS).default("cash"),
  note: z.string().trim().max(300).default(""),
  date: date.optional(),
});
