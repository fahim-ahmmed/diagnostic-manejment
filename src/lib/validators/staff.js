import { z } from "zod";
import { ASSIGNABLE_ROLES } from "../staff/service.js";

const roleEnum = z.enum(ASSIGNABLE_ROLES);

// .strict(): অতিরিক্ত ফিল্ড (clinicId, disabled, ...) পাঠালে 400 (mass assignment বন্ধ)
export const createStaffSchema = z
  .object({
    name: z.string().trim().min(2, "নাম দিন").max(80),
    email: z.string().trim().toLowerCase().email("সঠিক ইমেইল দিন").max(254),
    password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষর").max(128),
    role: roleEnum,
  })
  .strict();

export const updateStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: roleEnum.optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(100),
    password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষর").max(128),
  })
  .strict();
