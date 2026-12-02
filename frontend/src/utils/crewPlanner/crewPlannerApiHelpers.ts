import { ApiError } from '@/services/api';

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return fallback;
  }

  const body = error.body;

  if (typeof body === 'string' && body.trim()) {
    return body.trim();
  }

  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message.trim();
    }
  }

  return fallback;
}

export function getApiWarnings(error: unknown): string[] {
  if (!(error instanceof ApiError)) {
    return [];
  }

  const body = error.body;
  if (!body || typeof body !== 'object' || !('warnings' in body)) {
    return [];
  }

  const warnings = (body as { warnings?: unknown }).warnings;
  if (!Array.isArray(warnings)) {
    return [];
  }

  return warnings
    .map((warning) => {
      if (typeof warning === 'string') {
        return warning.trim();
      }

      if (warning && typeof warning === 'object' && 'message' in warning) {
        const message = (warning as { message?: unknown }).message;
        return typeof message === 'string' ? message.trim() : String(message ?? '').trim();
      }

      return String(warning ?? '').trim();
    })
    .filter(Boolean);
}

export function isApiWarningStatus(status: number): boolean {
  return status === 400 || status === 409 || status === 422;
}

export function unwrapMasterNodes(response: unknown): import('@/types/masterdata.types').ApiMasterNode[] {
  if (Array.isArray(response)) {
    return response;
  }

  if (!response || typeof response !== 'object') {
    return [];
  }

  const wrapped = response as Record<string, unknown>;
  for (const key of ['data', 'result', 'items']) {
    const candidate = wrapped[key];
    if (Array.isArray(candidate)) {
      return candidate as import('@/types/masterdata.types').ApiMasterNode[];
    }
  }

  return [];
}
