import { getToken } from '@/auth';
import environment from '@/config/environment';

// Same path shape as Digital Apps (…/api/ + MMS/Masterdata). The bearer token is the
// starter's login token; the copied calls otherwise stay the same.
const API_URL = `${environment.API_BASE_URL}/api/`;

function requestHeaders(json: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export class ApiError extends Error {
  status: number;
  body?: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : ({} as T);
}

async function parseErrorBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function apiGet<T>(endpoint: string, query?: Record<string, string | number | boolean | null | undefined>): Promise<T> {
  const url = new URL(`${API_URL}${endpoint}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value != null) {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const response = await fetch(url.toString(), { headers: requestHeaders(false) });
  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return parseJsonResponse<T>(response);
}

export async function apiGetText(
  endpoint: string,
  query?: Record<string, string | number | boolean | null | undefined>,
): Promise<string> {
  const url = new URL(`${API_URL}${endpoint}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value != null) {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const response = await fetch(url.toString(), { headers: requestHeaders(false) });
  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return response.text();
}

export async function apiPost<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: requestHeaders(true),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return parseJsonResponse<T>(response);
}

export async function apiPut<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: 'PUT',
    body: body instanceof FormData ? body : JSON.stringify(body),
    headers: requestHeaders(!(body instanceof FormData)),
  });

  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return parseJsonResponse<T>(response);
}

export async function apiDelete<T>(endpoint: string, query?: Record<string, string>): Promise<T> {
  const url = new URL(`${API_URL}${endpoint}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });
  }

  const response = await fetch(url.toString(), { method: 'DELETE', headers: requestHeaders(false) });
  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return parseJsonResponse<T>(response);
}

export async function apiDeleteWithBody<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: 'DELETE',
    headers: requestHeaders(true),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return parseJsonResponse<T>(response);
}

export async function apiPostFormData<T>(endpoint: string, formData: FormData): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: requestHeaders(false),
    body: formData,
  });

  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return parseJsonResponse<T>(response);
}

export interface BlobResponse {
  blob: Blob;
  headers: Headers;
}

export async function apiGetBlob(endpoint: string, query?: Record<string, string>): Promise<BlobResponse> {
  const url = new URL(`${API_URL}${endpoint}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });
  }

  const response = await fetch(url.toString(), { headers: requestHeaders(false) });
  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}`, response.status, await parseErrorBody(response));
  }

  return {
    blob: await response.blob(),
    headers: response.headers,
  };
}

export async function readBlobErrorMessage(blob: Blob, fallback: string): Promise<string> {
  try {
    const text = await blob.text();
    const parsed = JSON.parse(text) as { message?: string; error?: string };
    return parsed.error?.trim() || parsed.message?.trim() || fallback;
  } catch {
    return fallback;
  }
}

export async function readApiErrorMessage(error: unknown, fallback: string): Promise<string> {
  if (error instanceof ApiError) {
    if (error.body instanceof Blob) {
      return readBlobErrorMessage(error.body, fallback);
    }

    if (error.body && typeof error.body === 'object') {
      const body = error.body as { message?: string; error?: string };
      return body.error?.trim() || body.message?.trim() || fallback;
    }

    return error.message || fallback;
  }

  if (error instanceof Error) {
    return error.message || fallback;
  }

  return fallback;
}

export async function fetchWithTimeoutAndRetry<T>(
  fn: () => Promise<T>,
  timeoutMs = 40000,
  retries = 1,
  retryDelayMs = 400,
): Promise<T> {
  const run = () =>
    Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Request timed out')), timeoutMs);
      }),
    ]);

  try {
    return await run();
  } catch (error) {
    if (retries <= 0) {
      throw error;
    }

    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    return run();
  }
}

export function getFileNameFromContentDisposition(contentDisposition: string | null): string | null {
  if (!contentDisposition) {
    return null;
  }

  const encoded = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    return decodeURIComponent(encoded.replace(/["']/g, ''));
  }

  return contentDisposition.match(/filename="?([^";]+)"?/i)?.[1]?.trim() || null;
}
