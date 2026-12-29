import { resolveApiUrl } from './authClient';

// Separate in-memory session token helper for the JobNova Admin Console.
// Never persisted in localStorage or sessionStorage, and completely isolated from user tokens.

let adminMemoryToken: string | null = null;
let adminUnauthorizedHandler: (() => void) | null = null;

export function setAdminAuthToken(token: string | null): void {
  adminMemoryToken = token && token.trim() ? token.trim() : null;
}

export function getAdminAuthToken(): string | null {
  return adminMemoryToken;
}

export function registerAdminUnauthorizedHandler(handler: (() => void) | null): void {
  adminUnauthorizedHandler = handler;
}

export async function adminFetch(input: string, init?: RequestInit): Promise<Response> {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const nextInit: RequestInit = { ...(init || {}) };
  const headers = new Headers(nextInit.headers || {});
  if (adminMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${adminMemoryToken}`);
  }
  nextInit.headers = headers;

  const res = await nativeFetch(resolveApiUrl(input), nextInit);
  const isAuthAttempt =
    input === '/api/admin/auth/login' ||
    input === '/api/admin/auth/setup' ||
    input === '/api/admin/auth/status';
  if (res.status === 401 && !isAuthAttempt && adminMemoryToken) {
    adminMemoryToken = null;
    if (adminUnauthorizedHandler) adminUnauthorizedHandler();
  }
  return res;
}
