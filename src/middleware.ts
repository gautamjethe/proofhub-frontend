import { NextResponse, type NextRequest } from "next/server";

// Fast redirect for signed-out visitors; the API remains the source of truth.
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has("wh_token");
  const { pathname } = req.nextUrl;
  // Public marketing homepage; signed-in users go straight to their dashboard.
  if (pathname === "/") {
    return hasSession ? NextResponse.redirect(new URL("/me", req.url)) : NextResponse.next();
  }
  // Public request forms (shared links) need no account.
  if (pathname.startsWith("/f/")) return NextResponse.next();
  if (pathname === "/login") {
    return hasSession ? NextResponse.redirect(new URL("/me", req.url)) : NextResponse.next();
  }
  if (!hasSession) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico|.*\\..*).*)"],
};
