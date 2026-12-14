import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * The production *.vercel.app address permanently redirects to the public
 * domain in NEXT_PUBLIC_SITE_URL, so customers and printed QR codes only ever
 * see the OceanX address. Preview deployments (unique hostnames) are unaffected.
 */
const LEGACY_HOSTS = new Set(["oceanx-housekeeping.vercel.app"]);

export async function proxy(request: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const host = request.headers.get("host") ?? "";
  if (site && LEGACY_HOSTS.has(host) && !site.includes(host)) {
    const target = new URL(request.nextUrl.pathname + request.nextUrl.search, site);
    return NextResponse.redirect(target, 308);
  }
  // Server-to-server API for OceanX Admin: no cookies, checked by its own key.
  if (request.nextUrl.pathname.startsWith("/api/platform/")) return NextResponse.next();
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
