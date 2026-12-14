import { createHmac, timingSafeEqual } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/manifest.webmanifest", "/sw.js", "/offline.html", "/icons", "/terms", "/privacy", "/preview", "/login", "/register", "/forgot-password", "/auth", "/pricing", "/r"];

const PUBLIC_ASSETS = ["/manifest.webmanifest", "/sw.js", "/offline.html", "/icons"];

function b64url(input: string) {
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

/** The user id if the access token is authentic and unexpired, otherwise null. */
async function verifiedUser(token: string, supabase: ReturnType<typeof createServerClient>): Promise<{ id: string } | null> {
  try {
    const [h, p, sig] = token.split(".");
    const header = JSON.parse(b64url(h).toString("utf8")) as { alg?: string };
    const secret = process.env.SUPABASE_JWT_SECRET;
    if (header.alg === "HS256" && secret) {
      const expected = createHmac("sha256", secret).update(`${h}.${p}`).digest();
      const given = b64url(sig);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      const claims = JSON.parse(b64url(p).toString("utf8")) as { sub?: string; exp?: number };
      if (!claims.sub || !claims.exp || claims.exp * 1000 <= Date.now()) return null;
      return { id: claims.sub };
    }
    // Asymmetric signing keys: verified locally against the cached public key set.
    const { data } = await supabase.auth.getClaims(token);
    return data?.claims?.sub ? { id: data.claims.sub } : null;
  } catch {
    return null;
  }
}

/** Refreshes the Supabase session cookie and guards private routes. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // Not connected to Supabase yet: show the setup screen instead of crashing.
    const p = request.nextUrl.pathname;
    if (p === "/setup" || PUBLIC_ASSETS.some((a) => p === a || p.startsWith(`${a}/`))) return response;
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Refreshes the session cookie when the access token has expired (network call
  // only then) and verifies the token's signature locally, so there is no round
  // trip to the auth server on every request. Pages re-check with getUser() on
  // the server and the database enforces RLS; this result only drives redirects.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session ? await verifiedUser(session.access_token, supabase) : null;

  const path = request.nextUrl.pathname;
  const isPublic = path === "/" || PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

  if (!user && !isPublic) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(redirect);
  }
  if (user && (path === "/login" || path === "/register")) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/dashboard";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }
  return response;
}
