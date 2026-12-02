import { ApiError } from '@/services/api';

export function getHttpErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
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

    return error.message || fallback;
  }

  if (error instanceof Error) {
    return error.message || fallback;
  }

  return fallback;
}

export function getApiErrorSeverity(status: number): 'warn' | 'error' {
  const isDuplicate = status === 409;
  const isValidation = status === 400 || status === 422;
  return isDuplicate || isValidation ? 'warn' : 'error';
}

export function getApiErrorSummary(status: number): string {
  if (status === 409) return 'Duplicate';
  if (status === 400 || status === 422) return 'Warning';
  return 'Error';
}
