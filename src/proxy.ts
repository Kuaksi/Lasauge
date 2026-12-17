import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, isValidSession, REMEMBER_COOKIE, REMEMBER_SECONDS, SESSION_COOKIE } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (await isValidSession(token)) {
    const res = NextResponse.next();
    // Remembered devices: push the expiry a year out on every page visit.
    if (request.cookies.get(REMEMBER_COOKIE)?.value === "1" && !request.nextUrl.pathname.startsWith("/api/")) {
      res.cookies.set(SESSION_COOKIE, token!, { ...cookieOptions(request), maxAge: REMEMBER_SECONDS });
      res.cookies.set(REMEMBER_COOKIE, "1", { ...cookieOptions(request), maxAge: REMEMBER_SECONDS });
    }
    return res;
  }
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Everything except the login page, the login API and static files.
  matcher: ["/((?!login|api/login|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
