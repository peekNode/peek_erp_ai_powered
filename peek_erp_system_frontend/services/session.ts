import { decodeJwt, isTokenExpired } from '@/utils/token';
import { API_ROUTES } from '@/constants/routes';
import type { AuthResponse } from '@/types/auth.types';

/**
 * Where the login is kept in the browser.
 * - "Remember me": in storage and in cookies that last as long as the login, 30 days.
 * - otherwise: only in session cookies, which the browser deletes when it is closed.
 */
const REFRESH = 'refresh_token';
const ACCESS = 'access_token';

function readCookie(name: string) {
  return document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || null;
}

/** Without seconds it is a session cookie. */
function writeCookie(name: string, value: string, seconds?: number) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  const age = seconds === undefined ? '' : `; max-age=${seconds}`;
  document.cookie = `${name}=${value}; path=/${age}; SameSite=Lax${secure}`;
}

export const getAccessCookie = () => (typeof window === 'undefined' ? null : readCookie(ACCESS));

export const getRefreshToken = () =>
  typeof window === 'undefined' ? null : (readCookie(REFRESH) ?? localStorage.getItem(REFRESH));

export function saveSession({ access_token, refresh_token }: Pick<AuthResponse, 'access_token' | 'refresh_token'>) {
  if (typeof window === 'undefined') return;
  const login = decodeJwt(refresh_token);
  if (login?.remember) {
    writeCookie(REFRESH, '', 0);
    localStorage.setItem(REFRESH, refresh_token);
    // The middleware only looks whether this cookie exists; an old token in it is renewed at once
    writeCookie(ACCESS, access_token, Math.max(login.exp - Math.floor(Date.now() / 1000), 0));
  } else {
    localStorage.removeItem(REFRESH);
    writeCookie(REFRESH, refresh_token);
    writeCookie(ACCESS, access_token);
  }
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(REFRESH);
  writeCookie(REFRESH, '', 0);
  writeCookie(ACCESS, '', 0);
}

/** The server said no: the login has ended. Other errors, such as no connection, do not end it. */
export class SessionEnded extends Error {
  constructor(message: string, readonly subscriptionEnded = false) {
    super(message);
  }
}

const NOTICE = 'login_notice';

/** Why the user was signed out, for the login page. */
export const leaveLoginNotice = (message: string) => sessionStorage.setItem(NOTICE, message);

export const readLoginNotice = () => (typeof window === 'undefined' ? null : sessionStorage.getItem(NOTICE));

export const clearLoginNotice = () => sessionStorage.removeItem(NOTICE);

/** The message when the subscription and its grace period are over, otherwise null. */
export function subscriptionEndedMessage(body: unknown): string | null {
  const b = (body || {}) as { message?: string; errorCode?: string; error_code?: string; error?: { code?: string; message?: string } };
  const code = b.errorCode ?? b.error_code ?? b.error?.code;
  return code === 'SUBSCRIPTION_ENDED' ? (b.message ?? b.error?.message ?? 'The subscription has ended.') : null;
}

async function renew(usedToken: string | null): Promise<string> {
  // Another tab may have renewed while this one was waiting
  const current = getAccessCookie();
  if (current && current !== usedToken && !isTokenExpired(current)) return current;

  const refresh_token = getRefreshToken();
  if (!refresh_token) throw new SessionEnded('No login');
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || '/api/v1'}${API_ROUTES.AUTH.REFRESH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token }),
  });
  if (res.status === 403) {
    const message = subscriptionEndedMessage(await res.json().catch(() => null));
    if (message) throw new SessionEnded(message, true);
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) throw new SessionEnded('Login has ended');
  if (!res.ok) throw new Error('The login could not be renewed');
  const { data } = (await res.json()) as { data: AuthResponse };
  saveSession(data);
  return data.access_token;
}

let running: Promise<string> | null = null;

/**
 * A new access token. Each refresh token works only once, so this runs once at a time,
 * in this tab and across all tabs.
 * @param usedToken the access token that is no longer accepted
 */
export function renewSession(usedToken: string | null): Promise<string> {
  running ??= (async () => {
    try {
      // Locks exist only on https and localhost
      if (!navigator.locks) return await renew(usedToken);
      return await navigator.locks.request('peek-session', () => renew(usedToken));
    } finally {
      running = null;
    }
  })();
  return running;
}
