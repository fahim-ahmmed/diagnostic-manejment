import { z } from "zod";
import { validateSchedule, validateLeaves, isValidDateString } from "../catalog/schedule.js";

const paisa = z.number().int("দাম পূর্ণসংখ্যা (পয়সায়) হতে হবে").min(0).max(100_000_000);
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "ID ঠিক নয়");

const photo = z
  .string()
  .max(300_000, "ছবি খুব বড় (২০০KB এর নিচে দিন)")
  .refine((s) => s === "" || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s), "শুধু PNG/JPG/WebP ছবি চলবে");

export const doctorSchema = z
  .object({
    name: z.string().trim().min(2, "নাম দিন").max(100),
    degrees: z.string().trim().max(200).default(""),
    specialty: z.string().trim().max(100).default(""),
    phone: z.string().trim().max(30).default(""),
    photo: photo.default(""),
    visitFee: paisa.default(0),
    schedule: z
      .array(
        z.object({
          day: z.number().int(),
          start: z.string(),
          end: z.string(),
          maxSerial: z.number().int(),
        })
      )
      .max(40)
      .default([]),
    leaves: z
      .array(z.object({ date: z.string(), reason: z.string().trim().max(100).default("") }))
      .max(366)
      .default([]),
    active: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(9999).default(0),
  })
  .superRefine((d, ctx) => {
    for (const message of [...validateSchedule(d.schedule), ...validateLeaves(d.leaves)]) {
      ctx.addIssue({ code: "custom", message, path: ["schedule"] });
    }
  });

export const doctorUpdateSchema = doctorSchema.innerType().partial().superRefine((d, ctx) => {
  const msgs = [...(d.schedule ? validateSchedule(d.schedule) : []), ...(d.leaves ? validateLeaves(d.leaves) : [])];
  for (const message of msgs) ctx.addIssue({ code: "custom", message, path: ["schedule"] });
});

const testBase = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9._-]{0,19}$/, "কোড: ইংরেজি অক্ষর/সংখ্যা/. _ - (সর্বোচ্চ ২০)"),
  name: z.string().trim().min(1, "নাম দিন").max(150),
  category: z.string().trim().min(1).max(60).default("অন্যান্য"),
  price: paisa.default(0),
  sampleType: z.string().trim().max(60).default(""),
  preparation: z.string().trim().max(300).default(""),
  reportTime: z.string().trim().max(60).default(""),
  active: z.boolean().default(true),
});
export const testSchema = testBase;
export const testUpdateSchema = testBase.omit({ code: true }).partial(); // কোড বদলানো যায় না

export const importMasterSchema = z.object({
  ids: z.array(objectId).max(3000).optional(),
  category: z.string().trim().max(60).optional(),
  all: z.boolean().optional(),
});

export const csvImportSchema = z.object({ csv: z.string().min(1, "CSV ফাঁকা").max(3_000_000, "ফাইল খুব বড়") });

const packageBase = z.object({
  name: z.string().trim().min(2, "প্যাকেজের নাম দিন").max(100),
  description: z.string().trim().max(500).default(""),
  testIds: z.array(objectId).min(1, "অন্তত একটা টেস্ট বাছুন").max(200),
  price: paisa,
  active: z.boolean().default(true),
});
export const packageSchema = packageBase;
export const packageUpdateSchema = packageBase.partial();

export const masterTestSchema = z.object({
  code: testBase.shape.code,
  name: testBase.shape.name,
  category: testBase.shape.category,
  suggestedPrice: paisa.default(0),
  sampleType: testBase.shape.sampleType,
  preparation: testBase.shape.preparation,
  reportTime: testBase.shape.reportTime,
});
export const masterTestUpdateSchema = masterTestSchema.omit({ code: true }).partial();

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "রং হেক্স কোড হতে হবে (যেমন #0f766e)");

export const settingsSchema = z
  .object({
    contact: z
      .object({
        phone: z.string().trim().max(60),
        email: z.string().trim().max(100).refine((s) => s === "" || /^\S+@\S+\.\S+$/.test(s), "সঠিক ইমেইল দিন"),
        address: z.string().trim().max(300),
      })
      .partial(),
    theme: z
      .object({
        logo: photo,
        padImage: z
          .string()
          .max(900_000, "প্যাড ছবি খুব বড় (৬০০KB এর নিচে দিন)")
          .refine((s) => s === "" || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s), "শুধু PNG/JPG/WebP ছবি চলবে"),
        printStyle: z.enum(["classic", "modern", "custom_pad"]),
        primaryColor: hexColor,
        headerText: z.string().trim().max(200),
        footerText: z.string().trim().max(300), billTitle: z.string().trim().max(80), counterName: z.string().trim().max(80), signatoryLabel: z.string().trim().max(80), workingHour: z.string().trim().max(120), noteBn: z.string().trim().max(400), noteEn: z.string().trim().max(300), onlineReportInfo: z.string().trim().max(400),
      })
      .partial(),
    settings: z
      .object({
        invoicePrefix: z.string().trim().regex(/^[A-Za-z0-9-]{1,10}$/, "প্রিফিক্স: ইংরেজি অক্ষর/সংখ্যা/হাইফেন (সর্বোচ্চ ১০)"),
        taxPercent: z.number().min(0).max(100),
        printSize: z.enum(["A4", "A5", "thermal80", "thermal58"]),
        patientPrefix: z.string().trim().regex(/^[A-Za-z0-9-]{1,10}$/, "রোগী নম্বরের প্রিফিক্স: ইংরেজি অক্ষর/সংখ্যা/হাইফেন (সর্বোচ্চ ১০)"),
      })
      .partial(),
  })
  .partial();

export { isValidDateString };
