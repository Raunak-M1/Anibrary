import { NextResponse, type NextRequest } from "next/server";

/**
 * Only forwards the current path as a request header so server layouts can read it.
 * No auth work happens here: identity is always verified server-side with auth.getUser().
 */
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon|opengraph-image|robots.txt|sitemap.xml).*)"],
};
