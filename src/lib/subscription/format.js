// সাবস্ক্রিপশনের দেখানোর লেখা (Pure, বাংলা)
import { toBnDigits } from "../money.js";
import { formatDateBn } from "../opd/dates.js";
import { dhakaDateOf } from "./period.js";

export function expiryLabel(expiresAt) {
  if (!expiresAt) return "মেয়াদ নেই";
  return formatDateBn(dhakaDateOf(expiresAt));
}

export function daysLabel(info) {
  if (info.daysLeft === null || info.daysLeft === undefined) return "-";
  if (info.daysLeft > 0) return `${toBnDigits(info.daysLeft)} দিন বাকি`;
  if (info.daysLeft === 0) return "আজ শেষ দিন";
  return `${toBnDigits(-info.daysLeft)} দিন আগে শেষ`;
}

export const STATE_BADGE = {
  ok: "bg-success-100 text-success-800",
  upcoming: "bg-warning-100 text-warning-800",
  grace: "bg-orange-100 text-orange-800",
  expired: "bg-danger-100 text-danger-800",
  suspended: "bg-default-200 text-default-800",
  no_expiry: "bg-default-100 text-default-700",
  invalid: "bg-default-100 text-default-700",
};
