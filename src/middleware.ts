import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, homeFor } from "@/lib/session";

// Coarse role gate. Pages also re-check the user against the database.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/" || pathname === "/login") {
    if (session) return NextResponse.redirect(new URL(homeFor(session.role), req.url));
    return pathname === "/" ? NextResponse.redirect(new URL("/login", req.url)) : NextResponse.next();
  }

  if (!session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/tenant") && session.role !== "TENANT") return NextResponse.redirect(new URL("/manager", req.url));
  if (pathname.startsWith("/manager") && session.role === "TENANT") return NextResponse.redirect(new URL("/tenant", req.url));
  if (pathname.startsWith("/manager/settings") && session.role !== "ADMIN")
    return NextResponse.redirect(new URL("/manager?error=Settings+are+restricted+to+System+Administrators", req.url));

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/tenant/:path*", "/manager/:path*"],
};
