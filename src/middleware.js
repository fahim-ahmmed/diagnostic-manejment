import { NextResponse } from "next/server";
import { parseHost } from "./lib/tenant/host.js";
import { checkCsrf, csrfAppliesTo } from "./lib/security/csrf.js";

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

const ADMIN_ONLY_PREFIXES = ["/super-admin", "/api/super-admin", "/api/setup", "/setup"];

export function middleware(req) {
  const host = req.headers.get("host") || "";
  const parsed = parseHost(host, {
    rootDomain: process.env.ROOT_DOMAIN || "localhost:3000",
    adminHost: process.env.ADMIN_HOST || "admin.localhost:3000",
  });
  const { pathname } = req.nextUrl;

  if (csrfAppliesTo(pathname)) {
    const csrf = checkCsrf({
      method: req.method,
      origin: req.headers.get("origin"),
      host,
      secFetchSite: req.headers.get("sec-fetch-site"),
    });
    if (!csrf.ok) {
      return Response.json({ ok: false, code: "csrf_blocked", message: "অনুরোধটা এই সাইট থেকে আসেনি" }, { status: 403 });
    }
  }

  if (parsed.type === "admin" || parsed.type === "root") {
    if (pathname === "/" || pathname.startsWith("/dashboard")) {
      return NextResponse.redirect(new URL("/super-admin", req.url));
    }
    return NextResponse.next();
  }

  if (parsed.type === "subdomain" || parsed.type === "custom") {
    if (ADMIN_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      return new NextResponse("Not found", { status: 404 });
    }
    return NextResponse.next();
  }

  if (parsed.type === "unknown") {
    return new NextResponse("Not found", { status: 404 });
  }

  return NextResponse.next();
}
