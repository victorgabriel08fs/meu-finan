// Optimistic gate: without a session cookie, pages redirect to /entrar and API
// routes answer 401. It never decides access on its own — the DAL
// (src/server/dal.ts) validates the session on every page, action and route.
// The one public page that also lives here is the homepage ("/"): static, no
// data; with a session cookie it sends the person on to /inicio. The terms and
// the privacy policy (/termos, /privacidade) are left out of the matcher:
// public and static, with or without a session.
import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { REQUEST_PATH_HEADER } from "@/lib/security/idle-lock";

/** Public pages that only exist while their token is configured (fail closed). */
const TOKEN_GATED: Record<string, "SETUP_TOKEN" | "RECOVERY_TOKEN"> = {
  "/primeiro-acesso": "SETUP_TOKEN",
  "/recuperar": "RECOVERY_TOKEN",
};

/**
 * Invite and reset links (/convite/<token>): public, gated by the link's own
 * token, which the page checks (rate-limited, constant-time comparison).
 */
const ACCESS_LINK_PREFIX = "/convite/";

/**
 * Same as `randomSecret` in src/server/env.ts (which is server-only and cannot
 * be imported here; proxy.test.ts checks they match). A shorter token would
 * make the page throw, so the route stays closed instead.
 */
export const MIN_TOKEN_LENGTH = 32;

/**
 * Deliberately matches no route: rewriting a request here makes Next render
 * app/not-found.tsx (the app's theme, in pt-BR) with a 404 status.
 */
const NOT_FOUND_PATH = "/nao-encontrada";

const UNLOCK_PATH = "/desbloquear";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const gate = TOKEN_GATED[pathname];
  if (gate) {
    // Without its token the page answers a real 404 and never renders; with
    // it, the page itself checks the rest.
    const token = process.env[gate]?.trim() ?? "";
    if (token && token.length < MIN_TOKEN_LENGTH) {
      console.warn(`${gate} curto: rota fechada`);
    }
    return token.length >= MIN_TOKEN_LENGTH
      ? NextResponse.next()
      : NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
  }

  if (pathname.startsWith(ACCESS_LINK_PREFIX)) return NextResponse.next();

  if (pathname === "/") {
    return getSessionCookie(request)
      ? NextResponse.redirect(new URL("/inicio", request.url))
      : NextResponse.next();
  }

  if (getSessionCookie(request)) {
    if (pathname.startsWith("/api/")) return NextResponse.next();
    // The page's path for the way back from /desbloquear (idle lock).
    const headers = new Headers(request.headers);
    const params = new URLSearchParams(search);
    params.delete("_rsc");
    const query = params.toString();
    headers.set(REQUEST_PATH_HEADER, `${pathname}${query ? `?${query}` : ""}`);
    return NextResponse.next({ request: { headers } });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "UNAUTHORIZED", message: "Sessão expirada." },
      },
      { status: 401 },
    );
  }

  const login = request.nextUrl.clone();
  login.pathname = "/entrar";
  login.search = "";
  // Signed out on the unlock screen: sign in and go where it would return.
  const target =
    pathname === UNLOCK_PATH
      ? request.nextUrl.searchParams.get("voltar")
      : `${pathname}${search}`;
  if (target) login.searchParams.set("voltar", target);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except the login page, the terms and the privacy policy (the homepage is handled above), Better Auth's own endpoints, the cron
  // route (Bearer CRON_SECRET), Next and Vercel internals (Web Analytics) and public assets and link/startup images (the service
  // worker included: the browser checks it for updates with or without a
  // session).
  matcher: [
    "/((?!entrar|termos|privacidade|api/auth|api/cron|_next/|_vercel/|favicon\\.ico|icon|apple-icon|opengraph-image|twitter-image|splash|manifest\\.webmanifest|robots\\.txt|sw\\.js).*)",
  ],
};
