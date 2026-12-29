import { ZodError } from "zod";
import { AppError } from "./errors.js";

export const json = (data, status = 200) => Response.json(data, { status });

/** রুট হ্যান্ডলারকে মুড়ে দেয়: AppError / Zod / অজানা এরর সব JSON এ রূপান্তর */
export function apiRoute(handler) {
  return async (req, routeCtx) => {
    try {
      return await handler(req, routeCtx);
    } catch (err) {
      if (err instanceof AppError) {
        return json({ ok: false, code: err.code, message: err.message }, err.status);
      }
      if (err instanceof ZodError) {
        return json(
          {
            ok: false,
            code: "validation_error",
            message: "ইনপুট ঠিক নয়",
            issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          },
          400
        );
      }
      console.error("[api] unexpected error:", err);
      return json({ ok: false, code: "server_error", message: "সার্ভারে সমস্যা হয়েছে" }, 500);
    }
  };
}
