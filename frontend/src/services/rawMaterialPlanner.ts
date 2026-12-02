// Every API call the Raw Material Planner makes, in one file.
//
// authGet/authPost/authPut/authDelete are the platform's client: they attach the bearer token
// and the X-Project-Id / X-Sub-Project-Id headers from the current selection, count the request
// in the global loader, and sign the user out on a 401. Nothing here builds a header or a URL
// by hand.
//
// The client throws on any non-2xx response (the RMP API answers 400 / 404 / 409 / 500 with the
// platform envelope in the body). `attempt` turns that throw back into an ApiResponse so pages
// can render `message` without try/catch at every call site.

import { BASE_URL, authGet, authPost, authPut, authDelete } from '../api';
import type { ApiResponse } from '../types';
import type { RawMaterial, RawMaterialInput } from '../types/rawMaterialPlanner';

const BASE = `${BASE_URL}/api/raw-material-planner`;

async function attempt<T>(call: () => Promise<ApiResponse<T>>): Promise<ApiResponse<T>> {
  try {
    return await call();
  } catch (err) {
    return { success: false, message: messageFrom(err), data: null };
  }
}

// The client throws `new Error(bodyText)`; the body is the platform envelope when the API
// produced it, or a bare "HTTP 500" when something upstream did.
function messageFrom(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(text) as Partial<ApiResponse<unknown>>;
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    // not JSON — fall through
  }
  return text || 'Request failed.';
}

export function getRawMaterials(options?: { categoryId?: number; includeInactive?: boolean }) {
  return attempt(() =>
    authGet<ApiResponse<RawMaterial[]>>(`${BASE}/raw-materials`, {
      categoryId: options?.categoryId,
      includeInactive: options?.includeInactive,
    }),
  );
}

export function getRawMaterial(id: number) {
  return attempt(() => authGet<ApiResponse<RawMaterial>>(`${BASE}/raw-materials/${id}`));
}

export function createRawMaterial(input: RawMaterialInput) {
  return attempt(() => authPost<ApiResponse<RawMaterial>>(`${BASE}/raw-materials`, input));
}

export function updateRawMaterial(id: number, input: RawMaterialInput) {
  return attempt(() => authPut<ApiResponse<RawMaterial>>(`${BASE}/raw-materials/${id}`, input));
}

export function deleteRawMaterial(id: number) {
  return attempt(() => authDelete<ApiResponse<boolean>>(`${BASE}/raw-materials/${id}`));
}
