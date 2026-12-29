import { getTenantContext } from "./context.js";
import { evaluateClinicAccess } from "./access.js";
import { forbidden, notFound, unauthorized } from "../errors.js";
import { hasPermission, moduleOfPermission } from "../permissions.js";

const LOCAL_OWNER = { id: "local-owner", name: "Owner (Local)", email: "owner@local", role: "super_admin" };

export function isSuperAdminBypassEnabled() {
  if (process.env.SUPER_ADMIN_NO_AUTH === "1") return true;
  if (process.env.SUPER_ADMIN_NO_AUTH === "0") return false;
  return process.env.NODE_ENV !== "production";
}

export async function requireClinicContext() {
  const ctx = await getTenantContext();
  if (!ctx.clinic) throw notFound("clinic_not_found");

  const access = evaluateClinicAccess(ctx.clinic);
  if (!access.allowed) throw forbidden(`clinic_${access.reason}`);

  if (!ctx.user) throw unauthorized();
  if (String(ctx.user.clinicId || "") !== ctx.clinic.id) throw forbidden("wrong_clinic");

  return { ...ctx, access, role: ctx.user.role, clinicId: ctx.clinic.id };
}

export async function requireSuperAdmin() {
  const ctx = await getTenantContext();
  if (ctx.parsed.type !== "admin" && ctx.parsed.type !== "root") throw notFound();
  if (isSuperAdminBypassEnabled()) {
    return { ...ctx, user: ctx.user?.role === "super_admin" ? ctx.user : LOCAL_OWNER };
  }
  if (!ctx.user) throw unauthorized();
  if (ctx.user.role !== "super_admin") throw forbidden("not_super_admin");
  return ctx;
}

export function requireModule(ctx, name) {
  if (ctx.clinic?.modules?.[name] !== true) throw forbidden("module_disabled", `Module "${name}" এই ক্লিনিকে চালু নেই`);
}

export function requirePermission(ctx, permission) {
  const mod = moduleOfPermission(permission);
  if (mod) requireModule(ctx, mod);
  if (!hasPermission(ctx.role, permission)) throw forbidden("permission_denied", `অনুমতি নেই: ${permission}`);
}
