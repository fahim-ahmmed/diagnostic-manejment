import { apiRoute } from "@/lib/api.js";
import { forbidden } from "@/lib/errors.js";

export const POST = apiRoute(async () => {
  throw forbidden(
    "setup_permanently_locked",
    "মাদার অ্যাকাউন্ট চিরস্থায়ীভাবে লক করা হয়েছে। নতুন কোনো মাদার অ্যাকাউন্ট তৈরি করা যাবে না।"
  );
});
