/** Thin fetch wrapper: base URL, Bearer token, JSON, typed errors with backend `detail`. */

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '');

const TOKEN_KEY = 'fitness.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  /** Field-level messages from FastAPI 422 responses, keyed by the last loc segment */
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

let unauthorizedHandler: (() => void) | null = null;
export function onUnauthorized(fn: () => void) {
  unauthorizedHandler = fn;
}

type Query = Record<string, string | number | boolean | null | undefined>;

function buildUrl(path: string, query?: Query) {
  const url = new URL(API_URL + path);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

function parseDetail(status: number, body: unknown): ApiError {
  const fallback =
    status === 0
      ? 'Сервер недоступний. Перевірте підключення та спробуйте ще раз.'
      : status >= 500
        ? 'Помилка на сервері. Спробуйте ще раз за хвилину.'
        : status === 403
          ? 'Недостатньо прав для цієї дії.'
          : status === 404
            ? 'Запис не знайдено.'
            : 'Не вдалося виконати запит.';
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === 'string') return new ApiError(status, detail);
    if (Array.isArray(detail)) {
      const fieldErrors: Record<string, string> = {};
      for (const item of detail) {
        if (item && typeof item === 'object' && 'msg' in item) {
          const loc = (item as { loc?: unknown[] }).loc;
          const key = Array.isArray(loc) && loc.length ? String(loc[loc.length - 1]) : '_';
          fieldErrors[key] = String((item as { msg: unknown }).msg);
        }
      }
      return new ApiError(status, 'Перевірте правильність заповнення полів.', fieldErrors);
    }
  }
  return new ApiError(status, fallback);
}

export async function request<T>(
  method: string,
  path: string,
  options: { body?: unknown; query?: Query; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStore.get();
  if (token && options.auth !== false) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw parseDetail(0, null);
  }

  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && token && options.auth !== false) unauthorizedHandler?.();
    throw parseDetail(res.status, data);
  }
  return data as T;
}

export const http = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body: body ?? {} }),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, { body }),
  del: (path: string) => request<void>('DELETE', path),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Не вдалося виконати запит.';
}
