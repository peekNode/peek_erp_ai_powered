import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { ApiResponse } from '@/types/api.types';
import {
  Product,
  Category,
  Subcategory,
  Brand,
  StockLevel,
  StockMovement,
  CreateProductDTO,
  UpdateProductDTO,
  CreateCategoryDTO,
  UpdateCategoryDTO,
  CreateBrandDTO,
  UpdateBrandDTO,
  CreateSubcategoryDTO,
  UpdateSubcategoryDTO,
} from '@/types/inventory.types';

// ─── Mappers ──────────────────────────────────────────────────────────────────

function mapCategory(raw: any): Category {
  return {
    id: raw.uuid,
    uuid: raw.uuid,
    categoryCode: raw.category_code,
    name: raw.name,
    description: raw.description,
    businessId: raw.business_id,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function mapBrand(raw: any): Brand {
  return {
    id: raw.uuid,
    uuid: raw.uuid,
    brandCode: raw.brand_code,
    name: raw.name,
    description: raw.description,
    businessId: raw.business_id,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function mapSubcategory(raw: any): Subcategory {
  return {
    id: raw.uuid,
    uuid: raw.uuid,
    subCategoryCode: raw.sub_category_code,
    categoryUuid: raw.category_uuid,
    category: raw.category ? mapCategory(raw.category) : undefined,
    name: raw.name,
    description: raw.description,
    businessId: raw.business_id,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function mapProduct(raw: any): Product {
  return {
    id: raw.uuid,
    uuid: raw.uuid,
    productCode: raw.product_code,
    name: raw.name,
    sku: raw.sku,
    barcode: raw.barcode,
    slug: raw.slug,
    unit: raw.unit,
    description: raw.description,
    categoryUuid: raw.category_uuid,
    subCategoryUuid: raw.sub_category_uuid,
    brandUuid: raw.brand_uuid,
    isExpiryEnabled: raw.is_expiry_enabled ?? false,
    isWarrantyEnabled: raw.is_warranty_enabled ?? false,
    isInstallmentEnabled: raw.is_installment_enabled ?? false,
    expiryAlertDays: raw.expiry_alert_days ?? 0,
    lowStockThreshold: raw.low_stock_threshold ?? 10,
    businessId: raw.business_id,
    category: raw.category ? mapCategory(raw.category) : undefined,
    subCategory: raw.subCategory ? mapSubcategory(raw.subCategory) : undefined,
    brand: raw.brand ? mapBrand(raw.brand) : undefined,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

// ─── Service ──────────────────────────────────────────────────────────────────

export const productService = {
  // ── Products ────────────────────────────────────────────────────────────────

  /**
   * Without explicit page/limit params this returns the whole catalogue: the API
   * pages results (default 10), and callers filter and paginate client-side.
   */
  async getProducts(params?: Record<string, any>): Promise<Product[]> {
    const fetchPage = async (p: Record<string, any> | undefined) => {
      const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.PRODUCTS, { params: p });
      const raw = response.data.data;
      const list: any[] = Array.isArray(raw) ? raw : (raw?.products ?? []);
      return { list, totalPages: Number(raw?.meta?.total_pages ?? raw?.meta?.totalPages ?? 1) };
    };
    if (params?.page !== undefined || params?.limit !== undefined) {
      return (await fetchPage(params)).list.map(mapProduct);
    }
    const all: any[] = [];
    for (let page = 1; page <= 50; page++) {
      const { list, totalPages } = await fetchPage({ ...params, page, limit: 100 });
      all.push(...list);
      if (list.length < 100 || page >= totalPages) break;
    }
    return all.map(mapProduct);
  },

  async getProductByUuid(uuid: string): Promise<Product> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.PRODUCT_BY_UUID(uuid));
    return mapProduct(response.data.data);
  },

  async createProduct(data: CreateProductDTO): Promise<Product> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.PRODUCTS, data);
    return mapProduct(response.data.data);
  },

  async updateProduct(uuid: string, data: UpdateProductDTO): Promise<Product> {
    const response = await apiClient.put<ApiResponse<any>>(API_ROUTES.BUSINESS.PRODUCT_BY_UUID(uuid), data);
    return mapProduct(response.data.data);
  },

  async deleteProduct(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.BUSINESS.PRODUCT_BY_UUID(uuid));
  },

  // ── Categories ──────────────────────────────────────────────────────────────

  async getCategories(params?: Record<string, any>): Promise<Category[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.CATEGORIES, { params });
    const raw = response.data.data;
    const list = Array.isArray(raw) ? raw : (raw?.categories ?? []);
    return list.map(mapCategory);
  },

  async createCategory(data: CreateCategoryDTO): Promise<Category> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.CATEGORIES, data);
    return mapCategory(response.data.data);
  },

  async updateCategory(uuid: string, data: UpdateCategoryDTO): Promise<Category> {
    const response = await apiClient.put<ApiResponse<any>>(`${API_ROUTES.BUSINESS.CATEGORIES}/${uuid}`, data);
    return mapCategory(response.data.data);
  },

  async deleteCategory(uuid: string): Promise<void> {
    await apiClient.delete(`${API_ROUTES.BUSINESS.CATEGORIES}/${uuid}`);
  },

  // ── Sub-categories ──────────────────────────────────────────────────────────

  async getSubcategories(params?: Record<string, any>): Promise<Subcategory[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.SUBCATEGORIES, { params });
    const raw = response.data.data;
    const list = Array.isArray(raw) ? raw : (raw?.subCategories ?? []);
    return list.map(mapSubcategory);
  },

  async createSubcategory(data: CreateSubcategoryDTO): Promise<Subcategory> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.SUBCATEGORIES, data);
    return mapSubcategory(response.data.data);
  },

  async updateSubcategory(uuid: string, data: UpdateSubcategoryDTO): Promise<Subcategory> {
    const response = await apiClient.put<ApiResponse<any>>(`${API_ROUTES.BUSINESS.SUBCATEGORIES}/${uuid}`, data);
    return mapSubcategory(response.data.data);
  },

  async deleteSubcategory(uuid: string): Promise<void> {
    await apiClient.delete(`${API_ROUTES.BUSINESS.SUBCATEGORIES}/${uuid}`);
  },

  // ── Brands ──────────────────────────────────────────────────────────────────

  async getBrands(params?: Record<string, any>): Promise<Brand[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.BRANDS, { params });
    const raw = response.data.data;
    const list = Array.isArray(raw) ? raw : (raw?.brands ?? []);
    return list.map(mapBrand);
  },

  async createBrand(data: CreateBrandDTO): Promise<Brand> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.BRANDS, data);
    return mapBrand(response.data.data);
  },

  async updateBrand(uuid: string, data: UpdateBrandDTO): Promise<Brand> {
    const response = await apiClient.put<ApiResponse<any>>(`${API_ROUTES.BUSINESS.BRANDS}/${uuid}`, data);
    return mapBrand(response.data.data);
  },

  async deleteBrand(uuid: string): Promise<void> {
    await apiClient.delete(`${API_ROUTES.BUSINESS.BRANDS}/${uuid}`);
  },

  // ── Stock ───────────────────────────────────────────────────────────────────

  async getStockLevels(params?: Record<string, any>): Promise<StockLevel[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.INVENTORY, { params });
    const raw = response.data.data;
    return Array.isArray(raw) ? raw : (raw?.data ?? []);
  },

  async getStockMovements(params?: Record<string, any>): Promise<StockMovement[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.STOCK_MOVEMENTS, { params });
    const raw = response.data.data;
    return Array.isArray(raw) ? raw : (raw?.data ?? []);
  },
};
