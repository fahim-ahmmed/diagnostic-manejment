import { z } from "zod";
import {
  WARD_TYPES,
  BED_TYPES,
  BED_STATUSES,
  DISCHARGE_STATUSES,
  CHARGE_TYPES,
  PAYMENT_METHODS,
  DELIVERY_TYPES,
  BABY_OUTCOMES,
  OT_STATUSES,
  BED_BILLING_MODES,
} from "../inpatient/constants.js";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "আইডি সঠিক নয়");
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "তারিখ YYYY-MM-DD হতে হবে");
const timeStr = z.string().regex(/^\d{2}:\d{2}$/, "সময় HH:MM হতে হবে");
const paisaInt = z.number().int("টাকা পূর্ণসংখ্যা পয়সায় হতে হবে").min(0, "ঋণাত্মক অঙ্ক গ্রহণযোগ্য নয়");

export const createWardSchema = z.object({
  name: z.string().trim().min(1, "ওয়ার্ডের নাম দিন").max(100),
  floor: z.string().trim().max(50).optional().default(""),
  type: z.enum(WARD_TYPES).optional().default("general"),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  notes: z.string().trim().max(500).optional().default(""),
  active: z.boolean().optional().default(true),
});

export const updateWardSchema = createWardSchema.partial();

export const createBedSchema = z.object({
  wardId: objectId,
  number: z.string().trim().min(1, "বেড নম্বর দিন").max(40),
  type: z.enum(BED_TYPES).optional().default("general"),
  dailyCharge: paisaInt,
  notes: z.string().trim().max(500).optional().default(""),
  active: z.boolean().optional().default(true),
});

export const updateBedSchema = z.object({
  number: z.string().trim().min(1).max(40).optional(),
  type: z.enum(BED_TYPES).optional(),
  dailyCharge: paisaInt.optional(),
  status: z.enum(BED_STATUSES).optional(),
  notes: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
});

export const createAdmissionSchema = z.object({
  patientId: objectId,
  bedId: objectId,
  doctorId: objectId,
  admittedAt: z.string().datetime().optional(),
  provisionalDiagnosis: z.string().trim().max(1000).optional().default(""),
  guardian: z
    .object({
      name: z.string().trim().max(120).optional().default(""),
      phone: z.string().trim().max(30).optional().default(""),
      relation: z.string().trim().max(60).optional().default(""),
    })
    .optional()
    .default({}),
  note: z.string().trim().max(1000).optional().default(""),
  initialAdvance: z
    .object({
      amount: z.number().int().min(1, "অগ্রিম ০-এর বেশি হতে হবে"),
      method: z.enum(PAYMENT_METHODS).optional().default("cash"),
      txnRef: z.string().trim().max(100).optional().default(""),
      note: z.string().trim().max(300).optional().default(""),
    })
    .optional(),
});

export const updateAdmissionSchema = z.object({
  provisionalDiagnosis: z.string().trim().max(1000).optional(),
  guardian: z
    .object({
      name: z.string().trim().max(120).optional().default(""),
      phone: z.string().trim().max(30).optional().default(""),
      relation: z.string().trim().max(60).optional().default(""),
    })
    .optional(),
  note: z.string().trim().max(1000).optional(),
});

export const addAdvanceSchema = z.object({
  amount: z.number().int().min(1, "অগ্রিম অঙ্ক ০-এর বেশি হতে হবে"),
  method: z.enum(PAYMENT_METHODS).optional().default("cash"),
  txnRef: z.string().trim().max(100).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

export const addChargeSchema = z.object({
  date: dateStr.optional(),
  type: z.enum(CHARGE_TYPES),
  name: z.string().trim().min(1, "চার্জের বিবরণ দিন").max(200),
  amount: paisaInt,
  qty: z.number().int().min(1).max(1000).optional().default(1),
  refType: z.string().trim().max(50).optional().default(""),
  refId: z.string().trim().max(100).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

export const updateChargeSchema = z.object({
  chargeId: objectId,
  date: dateStr.optional(),
  type: z.enum(CHARGE_TYPES).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  amount: paisaInt.optional(),
  qty: z.number().int().min(1).max(1000).optional(),
  note: z.string().trim().max(300).optional(),
});

export const deleteChargeSchema = z.object({
  chargeId: objectId,
});

export const transferBedSchema = z.object({
  toBedId: objectId,
  transferredAt: z.string().datetime().optional(),
  reason: z.string().trim().max(500).optional().default(""),
});

export const dischargeSchema = z.object({
  status: z.enum(DISCHARGE_STATUSES).default("discharged"),
  dischargedAt: z.string().datetime().optional(),
  dischargeNote: z.string().trim().max(2000).optional().default(""),
  dischargeSummary: z
    .object({
      finalDiagnosis: z.string().trim().max(1000).optional().default(""),
      treatmentGiven: z.string().trim().max(2000).optional().default(""),
      conditionAtDischarge: z.string().trim().max(500).optional().default(""),
      advice: z.string().trim().max(2000).optional().default(""),
      followUpDate: z.string().trim().max(40).optional().default(""),
    })
    .optional()
    .default({}),
  discountPercent: z.number().min(0).max(100).optional().default(0),
  discountDoctorId: objectId.optional().nullable(),
  discountReason: z.string().trim().max(300).optional().default(""),
});

const babySchema = z.object({
  gender: z.enum(["male", "female", "other"]),
  weightGrams: z.number().int().min(0).max(10000).optional().default(0),
  condition: z.string().trim().max(300).optional().default(""),
  outcome: z.enum(BABY_OUTCOMES).optional().default("live"),
  apgar1: z.string().trim().max(20).optional().default(""),
  apgar5: z.string().trim().max(20).optional().default(""),
  birthTime: z.string().trim().max(20).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

export const createDeliverySchema = z.object({
  admissionId: objectId,
  type: z.enum(DELIVERY_TYPES),
  deliveredAt: z.string().datetime().optional(),
  doctorId: objectId.optional().nullable(),
  doctorName: z.string().trim().max(120).optional().default(""),
  assistantName: z.string().trim().max(120).optional().default(""),
  anaesthetistName: z.string().trim().max(120).optional().default(""),
  motherCondition: z.string().trim().max(500).optional().default(""),
  complications: z.string().trim().max(500).optional().default(""),
  babies: z.array(babySchema).min(1, "অন্তত একজন নবজাতকের তথ্য দিন").max(6),
  packageName: z.string().trim().max(120).optional().default(""),
  packagePrice: paisaInt.optional().default(0),
  extraCharges: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(150),
        amount: paisaInt,
        qty: z.number().int().min(1).max(100).optional().default(1),
      })
    )
    .optional()
    .default([]),
  billToAdmission: z.boolean().optional().default(true),
  note: z.string().trim().max(1000).optional().default(""),
});

export const updateDeliverySchema = z.object({
  motherCondition: z.string().trim().max(500).optional(),
  complications: z.string().trim().max(500).optional(),
  assistantName: z.string().trim().max(120).optional(),
  anaesthetistName: z.string().trim().max(120).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const createOtBookingSchema = z
  .object({
    admissionId: objectId,
    date: dateStr,
    startTime: timeStr,
    endTime: timeStr,
    otRoom: z.string().trim().min(1).max(50).optional().default("OT-1"),
    procedure: z.string().trim().min(1, "অপারেশনের নাম দিন").max(200),
    surgeonId: objectId.optional().nullable(),
    surgeonName: z.string().trim().max(120).optional().default(""),
    anaesthetistName: z.string().trim().max(120).optional().default(""),
    assistantName: z.string().trim().max(120).optional().default(""),
    chargeAmount: paisaInt.optional().default(0),
    addChargeToAdmission: z.boolean().optional().default(true),
    note: z.string().trim().max(1000).optional().default(""),
  })
  .refine((v) => v.endTime > v.startTime, { message: "শেষের সময় শুরুর সময়ের পরে হতে হবে", path: ["endTime"] });

export const updateOtBookingSchema = z.object({
  date: dateStr.optional(),
  startTime: timeStr.optional(),
  endTime: timeStr.optional(),
  otRoom: z.string().trim().min(1).max(50).optional(),
  procedure: z.string().trim().min(1).max(200).optional(),
  surgeonName: z.string().trim().max(120).optional(),
  anaesthetistName: z.string().trim().max(120).optional(),
  assistantName: z.string().trim().max(120).optional(),
  status: z.enum(OT_STATUSES).optional(),
  chargeAmount: paisaInt.optional(),
  addChargeToAdmission: z.boolean().optional(),
  cancelReason: z.string().trim().max(500).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const inpatientSettingsSchema = z.object({
  bedBillingMode: z.enum(BED_BILLING_MODES).optional(),
  per24hGraceMinutes: z.number().int().min(0).max(720).optional(),
  requireDiscountDoctor: z.boolean().optional(),
  deliveryPackages: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40).optional(),
        name: z.string().trim().min(1).max(120),
        type: z.enum(DELIVERY_TYPES),
        price: paisaInt,
      })
    )
    .optional(),
  birthFormHeader: z.string().trim().min(1).max(200).optional(),
  birthFormFooter: z.string().trim().min(1).max(500).optional(),
});

export const dischargeTemplateSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  paper: z.enum(["A4", "A5"]).optional(),
  showLogo: z.boolean().optional(),
  showProvisionalDiagnosis: z.boolean().optional(),
  showFinalDiagnosis: z.boolean().optional(),
  showTreatmentGiven: z.boolean().optional(),
  showConditionAtDischarge: z.boolean().optional(),
  showAdvice: z.boolean().optional(),
  showFollowUp: z.boolean().optional(),
  showBedBreakdown: z.boolean().optional(),
  showManualCharges: z.boolean().optional(),
  showAdvances: z.boolean().optional(),
  headerNote: z.string().trim().max(500).optional(),
  footerNote: z.string().trim().max(500).optional(),
  doctorSignatureLabel: z.string().trim().max(100).optional(),
  receiverSignatureLabel: z.string().trim().max(100).optional(),
});
