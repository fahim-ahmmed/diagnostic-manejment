import { z } from "zod";
import { PLAN_KEYS } from "../config/plans.config.js";
import { RESERVED_SLUGS } from "../tenant/host.js";

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "slug: ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন (৩-৪০ অক্ষর)")
  .refine((s) => !RESERVED_SLUGS.includes(s), "এই slug সংরক্ষিত");

const domain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/, "সঠিক ডোমেইন লিখুন (যেমন fahim.com)");

const optionalDomain = z.union([domain, z.literal("")]).optional();

const dateString = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), "সঠিক তারিখ দিন")
  .optional()
  .or(z.literal(""));

const admin = z.object({
  name: z.string().trim().min(2, "ম্যানেজারের নাম দিন"),
  email: z.string().trim().toLowerCase().email("সঠিক ইমেইল দিন"),
  password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষর"),
});

const initialStaffItem = z.object({
  name: z.string().trim().min(2, "স্টাফের নাম দিন"),
  email: z.string().trim().toLowerCase().email("স্টাফের সঠিক ইমেইল দিন"),
  password: z.string().min(8, "স্টাফের পাসওয়ার্ড কমপক্ষে ৮ অক্ষর"),
  role: z.enum(["receptionist", "lab_tech"]).default("receptionist"),
  salaryBdt: z.number().min(0).optional(),
});

const contactSchema = z
  .object({
    phone: z.string().trim().optional().default(""),
    email: z.string().trim().optional().default(""),
    address: z.string().trim().optional().default(""),
  })
  .optional();

const themeSchema = z
  .object({
    primaryColor: z.string().trim().optional(),
    workingHour: z.string().trim().optional(),
  })
  .optional();

const settingsSchema = z
  .object({
    invoicePrefix: z.string().trim().max(12).optional(),
  })
  .optional();

export const createClinicSchema = z.object({
  name: z.string().trim().min(2, "ক্লিনিকের নাম দিন"),
  slug,
  customDomain: optionalDomain,
  plan: z.enum(PLAN_KEYS),
  hospital: z.boolean().optional().default(false),
  modules: z.record(z.boolean()).optional(),
  status: z.enum(["trial", "active"]).default("trial"),
  expiresAt: dateString,
  graceDays: z.number().int().min(0).max(60).default(3),
  maxStaff: z.number().int().min(1).max(500).optional(),
  contact: contactSchema,
  theme: themeSchema,
  settings: settingsSchema,
  admin,
  staff: z.array(initialStaffItem).max(20).optional().default([]),
});

export const updateClinicSchema = z
  .object({
    name: z.string().trim().min(2),
    customDomain: optionalDomain,
    plan: z.enum(PLAN_KEYS),
    modules: z.record(z.boolean()),
    status: z.enum(["trial", "active", "suspended"]),
    expiresAt: dateString,
    graceDays: z.number().int().min(0).max(60),
    maxStaff: z.number().int().min(1).max(500).optional(),
    contact: contactSchema,
    theme: themeSchema,
    settings: settingsSchema,
  })
  .partial();

export const setupSchema = z.object({
  token: z.string().min(1, "সেটআপ টোকেন দিন"),
  name: z.string().trim().min(2, "নাম দিন"),
  email: z.string().trim().toLowerCase().email("সঠিক ইমেইল দিন"),
  password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষর"),
});
