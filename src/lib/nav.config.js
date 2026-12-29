// রোল-ভিত্তিক পরিচ্ছন্ন ড্যাশবোর্ড সাইডবার:
// - ম্যানেজার (clinic_admin): শুধু সেটআপ, হিসাব ও পরিচালনা (কোনো বিলিং/সিরিয়াল/বেড বুকিং নয়)
// - ফ্রন্টডেস্ক (receptionist): বিলিং, ডাক্তার সিরিয়াল বুক, বেড বুকিং ও ল্যাব রিপোর্ট প্রিন্ট
// - ল্যাব (lab_tech): ল্যাব রিপোর্ট এন্ট্রি ও প্রিন্ট
import { hasPermission } from "./permissions.js";

export const NAV_GROUPS = [
  { key: "core",    label: "মূল প্যানেল" },
  { key: "setup",   label: "সেন্টার সেটআপ" },
  { key: "manage",  label: "ব্যবস্থাপনা" },
];

// ম্যানেজার / মালিকের জন্য সহজ ও পরিচ্ছন্ন ৮টি মেনু (কোনো জটিল/অপ্রয়োজনীয় মেনু নেই)
const MANAGER_NAV = [
  { id: "overview",     group: "core",   icon: "home",     href: "/dashboard",                 label: "ড্যাশবোর্ড",           module: null,        built: true },
  { id: "hishab",       group: "core",   icon: "wallet",   href: "/dashboard/hishab",          label: "হিসাব ও আয়-ব্যয়",     module: null,        built: true },
  { id: "lab-view",     group: "core",   icon: "flask",    href: "/dashboard/lab",             label: "ল্যাব রিপোর্ট",         module: "lab",       built: true },

  { id: "tests",        group: "setup",  icon: "list",     href: "/dashboard/tests",           label: "টেস্ট ও মূল্য তালিকা",  module: "tests",     built: true },
  { id: "doctors",      group: "setup",  icon: "doctor",   href: "/dashboard/doctors",         label: "ডাক্তার ও সময়সূচি",    module: null,        built: true },
  { id: "wards",        group: "setup",  icon: "bed",      href: "/dashboard/inpatient/wards", label: "রুম, কেবিন ও বেড",      module: "inpatient", built: true },
  { id: "branding",     group: "setup",  icon: "settings", href: "/dashboard/branding",        label: "লোগো ও প্রিন্ট প্যাড",   module: null,        built: true },

  { id: "staff",        group: "manage", icon: "staff",    href: "/dashboard/staff",           label: "স্টাফ অ্যাকাউন্ট",       module: null,        built: true },
  { id: "subscription", group: "manage", icon: "crown",    href: "/dashboard/subscription",    label: "সাবস্ক্রিপশন",          module: null,        built: true },
];

// ফ্রন্টডেস্ক, ক্যাশিয়ার, ল্যাব ও অন্যান্য স্টাফের জন্য অপারেশনাল মেনু
export const NAV_ITEMS = [
  { id: "overview",     group: "core",   icon: "home",     href: "/dashboard",              label: "ড্যাশবোর্ড",           module: null,        permission: "dashboard.view", built: true },
  { id: "billing",      group: "core",   icon: "receipt",  href: "/dashboard/billing",      label: "বিলিং ও টেস্ট অর্ডার",  module: "billing",   permission: "billing.view",   built: true },
  { id: "appointments", group: "core",   icon: "calendar", href: "/dashboard/appointments", label: "ডাক্তার সিরিয়াল বুক",  module: "opd",       permission: "opd.view",       built: true },
  { id: "inpatient",    group: "core",   icon: "bed",      href: "/dashboard/inpatient",    label: "রুম ও বেড বুকিং",      module: "inpatient", permission: "inpatient.view", built: true },
  { id: "lab",          group: "core",   icon: "flask",    href: "/dashboard/lab",          label: "ল্যাব রিপোর্ট প্রিন্ট",  module: "lab",       permission: "lab.view",       built: true },
  { id: "patients",     group: "setup",  icon: "users",    href: "/dashboard/patients",     label: "রোগী তালিকা",          module: null,        permission: "patients.view",  built: true },
  { id: "doctors",      group: "setup",  icon: "doctor",   href: "/dashboard/doctors",      label: "ডাক্তার তালিকা",       module: null,        permission: "doctors.view",   built: true },
  { id: "tests",        group: "setup",  icon: "list",     href: "/dashboard/tests",        label: "টেস্ট তালিকা",         module: "tests",     permission: "tests.view",     built: true },
];

export const SETTINGS_LINKS = [
  { id: "branding",         href: "/dashboard/branding",                  label: "লোগো ও প্রিন্ট প্যাড ডিজাইন", module: null,      permission: "settings.manage", built: true },
  { id: "invoice-template", href: "/dashboard/settings/invoice-template", label: "অ্যাডভান্সড ইনভয়েস টেমপ্লেট", module: "billing", permission: "settings.manage", built: true },
  { id: "report-template",  href: "/dashboard/settings/report-template",  label: "অ্যাডভান্সড ল্যাব রিপোর্ট প্যাড", module: "lab",  permission: "settings.manage", built: true },
  { id: "export",           href: "/dashboard/settings/export",           label: "ডেটা ব্যাকআপ (ZIP)",           module: null,      permission: "settings.manage", built: true },
];

export function visibleNav(clinic, role) {
  if (role === "clinic_admin") {
    return MANAGER_NAV.filter((i) => i.built && (!i.module || clinic?.modules?.[i.module] === true));
  }
  return NAV_ITEMS.filter(
    (i) => i.built && (!i.module || clinic?.modules?.[i.module] === true) && hasPermission(role, i.permission)
  );
}

export function visibleSettingsLinks(clinic, role) {
  return SETTINGS_LINKS.filter(
    (i) => i.built && (!i.module || clinic?.modules?.[i.module] === true) && hasPermission(role, i.permission)
  );
}
