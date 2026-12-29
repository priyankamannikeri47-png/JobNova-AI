// In-memory session token helper for Stage 10 React SPA.
// Tokens are kept strictly in JavaScript closure memory (never localStorage or sessionStorage).

let memoryToken: string | null = null;
let interceptorInstalled = false;
let unauthorizedHandler: (() => void) | null = null;

export function setMemoryAuthToken(token: string | null): void {
  memoryToken = token && token.trim() ? token.trim() : null;
}

export function getMemoryAuthToken(): string | null {
  return memoryToken;
}

export function clearLegacyDocumentLocalStorage(): void {
  const keys = [
    'jobnova_saved_resumes_v1',
    'jobnova_saved_cover_letters',
    'jobnova_saved_jd_analyses',
    'jobnova_saved_interview_sessions',
    'jobnova_analyzer_records',
  ];
  for (const key of keys) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }
}

export function installAuthFetchInterceptor(onUnauthorized: () => void): void {
  unauthorizedHandler = onUnauthorized;
  interceptorInstalled = true;
}

const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

export function resolveApiUrl(apiPath: string): string {
  if (!API_BASE_URL || !apiPath.startsWith('/api/')) return apiPath;
  return `${API_BASE_URL}${apiPath}`;
}

export async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const urlStr = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
  if (!urlStr.startsWith('/api/')) {
    return nativeFetch(input, init);
  }

  const nextInit: RequestInit = { ...(init || {}) };
  const headers = new Headers(
    nextInit.headers || (input instanceof Request ? input.headers : undefined) || {},
  );
  if (memoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  nextInit.headers = headers;

  const targetUrl = resolveApiUrl(urlStr);
  const res = await nativeFetch(targetUrl, nextInit);
  const isAuthAttempt = urlStr === '/api/auth/login' || urlStr === '/api/auth/register';
  if (res.status === 401 && !isAuthAttempt && memoryToken) {
    memoryToken = null;
    if (interceptorInstalled && unauthorizedHandler) unauthorizedHandler();
  }
  return res;
}
