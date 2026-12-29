import { z } from "zod";
import { normalizeBdPhone } from "../patients/phone.js";
import { isValidDateString } from "../catalog/schedule.js";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "ID ঠিক নয়");

const phone = z
  .string()
  .trim()
  .default("")
  .transform((s, ctx) => {
    if (!s) return "";
    const n = normalizeBdPhone(s);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "মোবাইল নম্বর ঠিক নয় (01XXXXXXXXX)" });
      return z.NEVER;
    }
    return n;
  });

const patientBase = z.object({
  name: z.string().trim().min(2, "রোগীর নাম দিন").max(100),
  age: z.number({ invalid_type_error: "বয়স সংখ্যায় দিন" }).int("বয়স পূর্ণসংখ্যা").min(0).max(130),
  ageUnit: z.enum(["year", "month", "day"]).default("year"),
  gender: z.enum(["male", "female", "other"], { errorMap: () => ({ message: "লিঙ্গ বাছুন" }) }),
  phone,
  address: z.string().trim().max(300).default(""),
  guardianName: z.string().trim().max(100).default(""),
  bloodGroup: z.enum(["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).default(""),
  notes: z.string().trim().max(500).default(""),
});

export const patientSchema = patientBase;
export const patientUpdateSchema = patientBase.partial();

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "সময় ঠিক নয়");

export const appointmentCreateSchema = z
  .object({
    patientId: objectId.optional(),
    newPatient: patientBase.optional(),
    doctorId: objectId,
    date: z.string().refine(isValidDateString, "তারিখ ঠিক নয়"),
    slotStart: hhmm.optional(),
    notes: z.string().trim().max(300).default(""),
  })
  .refine((d) => !!d.patientId !== !!d.newPatient, {
    message: "হয় বিদ্যমান রোগী বাছুন, নয়তো নতুন রোগীর তথ্য দিন",
    path: ["patientId"],
  });

export const appointmentStatusSchema = z.object({
  status: z.enum(["arrived", "seen", "cancelled", "no_show"]),
  cancelReason: z.string().trim().max(200).optional(),
});
