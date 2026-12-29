import { z } from "zod";
import { validateParameters } from "../lab/template-validate.js";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "ID ঠিক নয়");
const optNum = z.number().finite().nullable().optional();

const range = z.object({
  gender: z.enum(["any", "male", "female"]).default("any"),
  minAgeYears: optNum,
  maxAgeYears: optNum,
  low: optNum,
  high: optNum,
  text: z.string().trim().max(100).optional(),
});

const param = z.object({
  key: z.string().trim(),
  name: z.string().trim().max(100),
  unit: z.string().trim().max(30).default(""),
  type: z.enum(["number", "text", "select"]),
  options: z.array(z.string().trim().max(60)).max(30).default([]),
  optional: z.boolean().default(false),
  refRanges: z.array(range).max(12).default([]),
  criticalLow: optNum,
  criticalHigh: optNum,
  plausibleMin: optNum,
  plausibleMax: optNum,
});

export const templateSchema = z
  .object({
    parameters: z.array(param).max(60),
    note: z.string().trim().max(500).default(""),
  })
  .superRefine((t, ctx) => {
    for (const message of validateParameters(t.parameters)) ctx.addIssue({ code: "custom", message, path: ["parameters"] });
  });

const values = z.record(z.string().max(200)).default({});

export const orderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("collect") }),
  z.object({ action: z.literal("process") }),
  z.object({ action: z.literal("save"), values, note: z.string().max(1000).default("") }),
  z.object({ action: z.literal("submit"), values, note: z.string().max(1000).default("") }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reopen"), reason: z.string().trim().min(3, "সংশোধনের কারণ লিখুন").max(300) }),
  z.object({ action: z.literal("deliver"), to: z.string().trim().max(100).default(""), note: z.string().trim().max(200).default("") }),
]);

export const manualOrderSchema = z.object({
  patientId: objectId,
  testIds: z.array(objectId).min(1, "অন্তত একটা টেস্ট বাছুন").max(30),
});

export const labSettingsSchema = z
  .object({
    requireSeparateApprover: z.boolean(),
    blockReportIfDue: z.boolean(),
    allowManualOrders: z.boolean(),
  })
  .partial();

const photo = z
  .string()
  .max(300_000, "স্বাক্ষরের ছবি ২০০KB এর নিচে দিন")
  .refine((s) => s === "" || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s), "শুধু PNG/JPG/WebP");

export const reportTemplateSchema = z.object({
  title: z.string().trim().min(1).max(60),
  paper: z.enum(["A4", "A5"]),
  showLogo: z.boolean(),
  showPatientNo: z.boolean(),
  showAge: z.boolean(),
  showGender: z.boolean(),
  showPhone: z.boolean(),
  showInvoiceNo: z.boolean(),
  showSampleInfo: z.boolean(),
  showRange: z.boolean(),
  showUnit: z.boolean(),
  showFlag: z.boolean(),
  showVerifyCode: z.boolean(),
  pageBreakPerTest: z.boolean(),
  headerText: z.string().trim().max(200),
  footerText: z.string().trim().max(300),
  disclaimer: z.string().trim().max(300),
  signatories: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(30),
        name: z.string().trim().min(1, "স্বাক্ষরকারীর নাম দিন").max(100),
        designation: z.string().trim().max(100).default(""),
        degree: z.string().trim().max(150).default(""),
        signature: photo.default(""),
        testCodes: z.string().trim().max(300).default(""),
      })
    )
    .max(6),
});
