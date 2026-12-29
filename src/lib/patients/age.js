import { toBnDigits } from "../money.js";

export const AGE_UNITS = ["year", "month", "day"];
export const AGE_UNIT_LABELS = { year: "বছর", month: "মাস", day: "দিন" };

export function formatAge(age, unit = "year") {
  if (age === null || age === undefined || age === "") return "-";
  return `${toBnDigits(age)} ${AGE_UNIT_LABELS[unit] || AGE_UNIT_LABELS.year}`;
}

export const GENDERS = ["male", "female", "other"];
export const GENDER_LABELS = { male: "পুরুষ", female: "মহিলা", other: "অন্যান্য" };
