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

  // 0. Visitors see the public page at the main address; people who are logged in see their dashboard.
  // A server for a single client has no public page (NEXT_PUBLIC_PUBLIC_SITE=false): it opens the login.
  const publicSite = process.env.NEXT_PUBLIC_PUBLIC_SITE !== 'false';
  if (pathname === '/' && !token) {
    return publicSite
      ? NextResponse.rewrite(new URL('/welcome', request.url))
      : NextResponse.redirect(new URL('/login', request.url));
  }
  if (pathname === '/welcome') return NextResponse.redirect(new URL('/', request.url));

  // 1. If trying to access dashboard/authenticated routes without a token
  if (!token && !isPublicRoute && !isTokenAuthRoute && !pathname.startsWith('/api')) {
    const loginUrl = new URL('/login', request.url);
    // loginUrl.searchParams.set('callbackUrl', encodeURI(pathname));
    return NextResponse.redirect(loginUrl);
  }

  // 2. If trying to access public auth routes while already authenticated
  // (a link from a password email must work for them too)
  if (token && isPublicRoute && !pathname.startsWith('/reset-password')) {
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
     * - favicon.ico, icon.svg, apple-icon.png (the logo, also needed without a login)
     */
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png).*)',
  ],
};
