import { NextResponse, type NextRequest } from "next/server";

/** UX-only redirect for signed-out visitors; real authorization happens server-side on every page and API call. */
export function proxy(req: NextRequest) {
  if (!req.cookies.get("abp_session")) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*"] };
