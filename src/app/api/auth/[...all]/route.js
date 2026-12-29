import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth.js";
import { guardedSignIn } from "@/lib/security/login-guard.js";

const handlers = toNextJsHandler(auth);

export const GET = handlers.GET;

// পাবলিক সাইন-আপ বন্ধ: ইউজার শুধু সার্ভার থেকে (Super Admin/সেটআপ) তৈরি হয়
export async function POST(req) {
  const { pathname } = new URL(req.url);
  if (pathname.endsWith("/sign-up/email")) {
    return Response.json({ ok: false, code: "signup_disabled" }, { status: 404 });
  }
  // লগইন: রেট-লিমিট + লকআউট + নিষ্ক্রিয় ইউজার (Phase 9)
  if (pathname.endsWith("/sign-in/email")) {
    return guardedSignIn(req, handlers.POST);
  }
  return handlers.POST(req);
}
