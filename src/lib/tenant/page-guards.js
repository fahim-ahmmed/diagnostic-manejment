import { redirect, notFound } from "next/navigation";
import { getTenantContext } from "./context.js";
import { evaluateClinicAccess } from "./access.js";
import { isSuperAdminBypassEnabled } from "./guards.js";
import { hasPermission, moduleOfPermission } from "../permissions.js";

const LOCAL_OWNER = { id: "local-owner", name: "Owner (Local)", email: "owner@local", role: "super_admin" };

export async function requireClinicPage({ permission } = {}) {
  const ctx = await getTenantContext();
  if (!ctx.clinic) notFound();

  const access = evaluateClinicAccess(ctx.clinic);
  if (!access.allowed) redirect("/suspended");

  if (!ctx.user) redirect("/login");
  if (String(ctx.user.clinicId || "") !== ctx.clinic.id) redirect("/login?error=wrong_clinic");

  const role = ctx.user.role;
  if (permission) {
    const mod = moduleOfPermission(permission);
    if (mod && ctx.clinic.modules?.[mod] !== true) notFound();
    if (!hasPermission(role, permission)) redirect("/dashboard");
  }

  return { ...ctx, access, role, clinicId: ctx.clinic.id };
}

export async function requireSuperAdminPage() {
  const ctx = await getTenantContext();
  if (ctx.parsed.type !== "admin" && ctx.parsed.type !== "root") notFound();
  if (isSuperAdminBypassEnabled()) {
    return { ...ctx, user: ctx.user?.role === "super_admin" ? ctx.user : LOCAL_OWNER };
  }
  if (!ctx.user) redirect("/login");
  if (ctx.user.role !== "super_admin") redirect("/login?error=forbidden");
  return ctx;
}
