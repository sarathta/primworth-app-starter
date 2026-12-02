import type { KmsApiResponse } from '@/types/kms.types';

export function isApiSuccess(response: KmsApiResponse | null | undefined): boolean {
  return response?.success !== false && response?.isSuccess !== false;
}

export function getApiMessage(response: KmsApiResponse | null | undefined, fallback: string): string {
  return response?.message?.trim() || fallback;
}

export function getHttpErrorMessage(error: unknown, fallback: string): string {
  const err = error as { body?: { message?: string; error?: string }; message?: string };
  if (err?.body && typeof err.body === 'object') {
    return err.body.error?.trim() || err.body.message?.trim() || fallback;
  }

  return err?.message?.trim() || fallback;
}

export function normalizeMasterName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '');
}

export function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export function singular(value: string): string {
  return value.endsWith('s') ? value.slice(0, -1) : value;
}

export function formatFileSize(value: number | string | null | undefined): string {
  const bytes = typeof value === 'string' ? Number(value) : value ?? 0;
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function optionLabel(options: { label: string; value: number }[], value: number | null): string {
  return options.find((item) => item.value === value)?.label ?? '';
}

export function chipValues(value: string | null | undefined): string[] {
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
