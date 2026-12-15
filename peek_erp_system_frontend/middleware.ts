import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_ROUTES = ['/login', '/forgot-password', '/reset-password'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // 🔐 Use access_token from cookies for middleware (set by auth service)
  const token = request.cookies.get('access_token')?.value;

  const isPublicRoute = PUBLIC_ROUTES.some((route) => pathname.startsWith(route));

  // Customer display authenticates with its own pairing token (?token=...) and its
  // images are served from /cs/static — neither needs (or may have) a login cookie.
  const isTokenAuthRoute =
    pathname.startsWith('/customer-display') || pathname.startsWith('/cs/static');

  // 1. If trying to access dashboard/authenticated routes without a token
  if (!token && !isPublicRoute && !isTokenAuthRoute && !pathname.startsWith('/api')) {
    const loginUrl = new URL('/login', request.url);
    // loginUrl.searchParams.set('callbackUrl', encodeURI(pathname));
    return NextResponse.redirect(loginUrl);
  }

  // 2. If trying to access public auth routes while already authenticated
  if (token && isPublicRoute) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
