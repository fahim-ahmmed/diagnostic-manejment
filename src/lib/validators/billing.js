import { z } from "zod";
import { isValidPercent } from "../billing/calc.js";
import { COPY_LAYOUTS, PAYMENT_METHODS, PRINT_COPY_TYPES } from "../billing/constants.js";
import { ROLES } from "../permissions.js";
import { isValidDateString } from "../catalog/schedule.js";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "ID ঠিক নয়");
// UI থেকে "" বা null এলে ঐচ্ছিক ফিল্ড অনুপস্থিত ধরা হয়
const optionalId = z.preprocess((v) => (v === "" || v === null ? undefined : v), objectId.optional());

const paisaAmount = z
  .number({ invalid_type_error: "টাকার পরিমাণ সংখ্যায় দিন" })
  .int("টাকা পূর্ণসংখ্যা (পয়সায়) হতে হবে")
  .min(1, "টাকার পরিমাণ ০ এর বেশি হতে হবে")
  .max(100_000_000_000);

const method = z.enum(PAYMENT_METHODS, { errorMap: () => ({ message: "পেমেন্টের মাধ্যম বাছুন" }) });
const percent = z
  .number({ invalid_type_error: "শতাংশ সংখ্যায় দিন" })
  .refine(isValidPercent, "শতাংশ ০ থেকে ১০০ এর মধ্যে, সর্বোচ্চ ২ দশমিক ঘর");
const idemKey = z.string().trim().regex(/^[A-Za-z0-9_.:-]{8,80}$/, "idempotencyKey ঠিক নয়").optional();

const invoiceItem = z.object({
  type: z.enum(["test", "package", "visit", "service"]),
  refId: optionalId,
  name: z.string().trim().max(200).optional(),
  unitPrice: z.number().int().min(0).max(100_000_000_000).optional(), // শুধু service আইটেমে গ্রহণযোগ্য; বাকিগুলোর দাম DB থেকে
  qty: z.number().int().min(1).max(1000).optional(),
});

// POS কাউন্টারের সরাসরি ওয়াক-ইন রোগীর তথ্য (আলাদা করে রোগী সেভ করার প্রয়োজন নেই)
const walkInPatientSchema = z.object({
  name: z.string().trim().min(2, "রোগীর নাম দিন").max(100),
  age: z.coerce.number().int("বয়স পূর্ণসংখ্যা দিন").min(0).max(130).default(25),
  ageUnit: z.enum(["year", "month", "day"]).default("year"),
  gender: z.enum(["male", "female", "other"]).default("male"),
  phone: z.string().trim().max(25).default(""),
  address: z.string().trim().max(300).default(""),
});

export const invoiceCreateSchema = z
  .object({
    patientId: optionalId,
    walkInPatient: walkInPatientSchema.optional(),
    appointmentId: optionalId,
    items: z.array(invoiceItem).min(1, "কমপক্ষে একটি টেস্ট বা সেবা বাছুন").max(60),
    discountPercent: percent.optional(),
    discountDoctorId: optionalId,
    discountReason: z.string().trim().max(300).optional(),
    referrerId: optionalId,
    payments: z
      .array(z.object({ amount: paisaAmount, method, txnRef: z.string().trim().max(100).optional() }))
      .max(6)
      .optional(),
    note: z.string().trim().max(500).optional(),
    idempotencyKey: idemKey,
  })
  .refine((d) => Boolean(d.patientId || d.walkInPatient), {
    message: "রোগীর নাম দিন অথবা রোগী নির্বাচন করুন",
    path: ["patientId"],
  });

export const paymentSchema = z.object({
  amount: paisaAmount,
  method,
  txnRef: z.string().trim().max(100).optional(),
  note: z.string().trim().max(300).optional(),
  idempotencyKey: idemKey,
});

const reason = z.string().trim().min(3, "কারণ লিখুন (কমপক্ষে ৩ অক্ষর)").max(300, "কারণ ৩০০ অক্ষরের মধ্যে লিখুন");

export const cancelSchema = z.object({ reason });
export const refundSchema = z.object({ amount: paisaAmount, method, reason });

export const printLogSchema = z.object({
  copies: z.array(z.enum(PRINT_COPY_TYPES)).max(2).optional(),
  paper: z.string().max(20).optional(),
});

export const billingSettingsSchema = z
  .object({
    requireDiscountDoctor: z.boolean(),
    maxDiscountPercent: percent,
    maxPercentByRole: z.record(z.enum(ROLES), percent),
    approvalRoles: z.array(z.enum(ROLES)).max(ROLES.length),
    printCopies: z.array(z.enum(PRINT_COPY_TYPES)).min(1, "কমপক্ষে একটি কপি বাছুন").max(2),
    copyLayout: z.enum(COPY_LAYOUTS),
  })
  .partial()
  .strict();

export const templateSaveSchema = z.object({ config: z.record(z.any()) });

export const reportQuerySchema = z.object({
  from: z.string().refine(isValidDateString, "শুরুর তারিখ ঠিক নয়"),
  to: z.string().refine(isValidDateString, "শেষ তারিখ ঠিক নয়"),
});
