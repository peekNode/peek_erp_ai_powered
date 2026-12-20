import apiClient from './apiClient';
import { ApiResponse } from '@/types/api.types';

type Params = Record<string, unknown>;
type Page<T> = T[] | ({ meta?: { total_pages?: number } } & Record<string, unknown>);

/**
 * A list used whole, such as a dropdown or the names of parents: categories, brands, suppliers.
 * The API sends at most 100 rows a page, so unless a page or a page size is asked for,
 * every page is fetched. `key` names the array in the response (`{ brands: [...], meta }`).
 */
export async function fetchAll<T>(url: string, key: string, params?: Params): Promise<T[]> {
  const pick = (raw: Page<T>): T[] => (Array.isArray(raw) ? raw : ((raw?.[key] as T[] | undefined) ?? []));
  if (params?.page || params?.limit) {
    const response = await apiClient.get<ApiResponse<Page<T>>>(url, { params });
    return pick(response.data.data);
  }
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const response = await apiClient.get<ApiResponse<Page<T>>>(url, { params: { ...params, page, limit: 100 } });
    const raw = response.data.data;
    all.push(...pick(raw));
    if (Array.isArray(raw) || page >= (raw?.meta?.total_pages ?? 1)) return all;
  }
}
