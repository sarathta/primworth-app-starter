// Every API call __Name__ makes, in one file, through the platform's client.
import { BASE_URL, authGet, authPost, authPut, authDelete } from '../api';
import type { ApiResponse } from '../types';
import type { Item, ItemInput } from '../types/__camel__';

const BASE = `${BASE_URL}/api/__kebab__`;

async function attempt<T>(call: () => Promise<ApiResponse<T>>): Promise<ApiResponse<T>> {
  try { return await call(); }
  catch (err) { return { success: false, message: messageFrom(err), data: null }; }
}

function messageFrom(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(text) as Partial<ApiResponse<unknown>>;
    if (typeof parsed.message === 'string') return parsed.message;
  } catch { /* not JSON */ }
  return text || 'Request failed.';
}

export const getItems = (options?: { includeInactive?: boolean }) =>
  attempt(() => authGet<ApiResponse<Item[]>>(`${BASE}/items`, { includeInactive: options?.includeInactive }));
export const getItem = (id: number) => attempt(() => authGet<ApiResponse<Item>>(`${BASE}/items/${id}`));
export const createItem = (input: ItemInput) => attempt(() => authPost<ApiResponse<Item>>(`${BASE}/items`, input));
export const updateItem = (id: number, input: ItemInput) => attempt(() => authPut<ApiResponse<Item>>(`${BASE}/items/${id}`, input));
export const deleteItem = (id: number) => attempt(() => authDelete<ApiResponse<boolean>>(`${BASE}/items/${id}`));
