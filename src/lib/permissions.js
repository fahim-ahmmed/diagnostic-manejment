// পারমিশন ফরম্যাট: "module.action" (যেমন billing.create)। "*" বা "billing.*" গ্রান্ট সমর্থিত।
import { MODULES } from "./config/modules.config.js";

export const ROLES = [
  "super_admin", "clinic_admin", "receptionist", "cashier",
  "lab_tech", "doctor", "accountant", "nurse",
];

export const ROLE_LABELS = {
  super_admin: "Super Admin",
  clinic_admin: "ক্লিনিক অ্যাডমিন",
  receptionist: "রিসেপশনিস্ট",
  cashier: "ক্যাশিয়ার",
  lab_tech: "ল্যাব টেকনিশিয়ান",
  doctor: "ডাক্তার",
  accountant: "অ্যাকাউন্ট্যান্ট",
  nurse: "নার্স/ওয়ার্ড",
};

// মডিউলের বাইরের (core) পারমিশন prefix
export const CORE_PERMISSION_PREFIXES = ["dashboard", "settings", "staff", "patients", "doctors"];

const ROLE_PERMISSIONS = {
  super_admin: ["*"],
  clinic_admin: ["*"],
  receptionist: [
    "dashboard.view", "patients.*", "doctors.view", "tests.view",
    "opd.*", "billing.view", "billing.create", "billing.print",
    "billing.pay", "billing.discount", "accounts.cashClose",
    "lab.view", "lab.print",
    "sms.view",
    "inpatient.view", "inpatient.write",
  ],
  cashier: [
    "dashboard.view", "patients.*", "doctors.view", "tests.view",
    "opd.*", "billing.view", "billing.create", "billing.pay", "billing.print", "accounts.cashClose",
    "billing.discount", "billing.reprint",
    "lab.view", "lab.print",
    "inpatient.view", "inpatient.write",
  ],
  lab_tech: ["dashboard.view", "patients.view", "tests.view", "lab.view", "lab.entry", "lab.print"],
  doctor: [
    "dashboard.view", "patients.view", "opd.view", "opd.update", "lab.view", "lab.approve", "lab.print",
    "inpatient.view", "inpatient.write", "delivery.*", "ot.view", "ot.manage",
  ],
  accountant: ["dashboard.view", "billing.view", "accounts.*", "referral.*", "analytics.view", "sms.view", "inpatient.view"],
  nurse: ["dashboard.view", "patients.view", "inpatient.*", "delivery.view", "delivery.write", "ot.view"],
};

export function permissionsForRole(role) {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function matchesGrant(grant, permission) {
  if (grant === "*") return true;
  if (grant === permission) return true;
  if (grant.endsWith(".*")) return permission.startsWith(grant.slice(0, -1));
  return false;
}

export function hasPermission(role, permission, extraGrants = []) {
  const grants = [...permissionsForRole(role), ...extraGrants];
  return grants.some((g) => matchesGrant(g, permission));
}

export function permissionPrefix(permission) {
  return String(permission).split(".")[0];
}

/** permission টা কোনো মডিউলের হলে সেই মডিউলের key, নাহলে null */
export function moduleOfPermission(permission) {
  const prefix = permissionPrefix(permission);
  return Object.prototype.hasOwnProperty.call(MODULES, prefix) ? prefix : null;
}
