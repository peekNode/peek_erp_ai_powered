// ─── Category ─────────────────────────────────────────────────────────────────
export interface Category {
  id: string;
  uuid: string;
  categoryCode: string;
  name: string;
  description?: string;
  businessId: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Subcategory ───────────────────────────────────────────────────────────────
export interface Subcategory {
  id: string;
  uuid: string;
  subCategoryCode: string;
  categoryUuid: string;
  category?: Category;
  name: string;
  description?: string;
  businessId: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Brand ─────────────────────────────────────────────────────────────────────
export interface Brand {
  id: string;
  uuid: string;
  brandCode: string;
  name: string;
  description?: string;
  businessId: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Product ───────────────────────────────────────────────────────────────────
export interface Product {
  id: string;
  uuid: string;
  productCode: string;
  name: string;
  sku?: string;
  barcode?: string;
  slug?: string;
  unit: string;
  description?: string;
  categoryUuid: string;
  subCategoryUuid?: string;
  brandUuid?: string;
  isExpiryEnabled: boolean;
  isWarrantyEnabled: boolean;
  isInstallmentEnabled: boolean;
  expiryAlertDays: number;
  lowStockThreshold: number;
  businessId: string;
  category?: Category;
  subCategory?: Subcategory;
  brand?: Brand;
  createdAt: string;
  updatedAt: string;
}

// ─── Current Stock (raw from API) ─────────────────────────────────────────────
export interface CurrentStockProduct {
  uuid: string;
  product_code: string;
  name: string;
  sku?: string;
  barcode?: string;
  unit: string;
  low_stock_threshold: number;
  is_expiry_enabled: boolean;
  category?: { uuid: string; name: string };
}

export interface CurrentStockItem {
  uuid: string;
  stock_code?: string;
  business_id: string;
  branch_id: string;
  product_uuid: string;
  expiry_date?: string | null;
  purchase_price: number;
  selling_price: number;
  min_price: number;
  last_price: number;
  available_quantity: number;
  product?: CurrentStockProduct;
  updatedAt?: string;
  updated_at?: string;
}

// ─── Stock Movement (raw from API) ────────────────────────────────────────────
export interface StockMovement {
  uuid: string;
  movement_code: string;
  business_id: string;
  branch_id: string;
  product_uuid: string;
  movement_type: 'sale' | 'purchase' | 'adjustment' | 'transfer';
  movement_direction: 'in' | 'out';
  quantity: number;
  reference_type?: string;
  reference_uuid?: string;
  remarks?: string;
  created_at: string;
  created_by?: string;
  product?: {
    uuid: string;
    product_code: string;
    name: string;
    sku?: string;
  };
}

// ─── Stock Adjustment ─────────────────────────────────────────────────────────

export type AdjustmentType =
  | 'expired_disposal'
  | 'branch_transfer'
  | 'supplier_return'
  | 'damage_write_off'
  | 'audit_correction'
  | 'stock_addition';

export interface StockAdjustmentItem {
  uuid: string;
  stock_adjustment_uuid: string;
  product_uuid: string;
  stock_uuid?: string | null;
  quantity: number;
  adjustment_type: 'increase' | 'decrease';
  purchase_price?: number | null;
  product?: {
    uuid: string;
    name: string;
    sku?: string;
    product_code: string;
  };
}

export interface StockAdjustment {
  uuid: string;
  adjustment_code: string;
  business_id: string;
  branch_id: string;
  adjustment_type?: AdjustmentType | null;
  total_loss_amount?: number | null;
  destination_branch_id?: string | null;
  connected_party_type?: string | null;
  connected_party_uuid?: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  remarks?: string;
  created_by?: string;
  approved_at?: string | null;
  approved_by?: string | null;
  createdAt: string;
  updatedAt?: string;
  items: StockAdjustmentItem[];
}

// ─── API Response shapes ───────────────────────────────────────────────────────
export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface StockListResponse {
  stocks: CurrentStockItem[];
  summary?: { low_stock: number; out_of_stock: number; stock_value: number };
  meta: PaginationMeta;
}

export interface MovementsListResponse {
  movements: StockMovement[];
  meta: PaginationMeta;
}

export interface AdjustmentsListResponse {
  adjustments: StockAdjustment[];
  meta: PaginationMeta;
}

// ─── Payloads ─────────────────────────────────────────────────────────────────
export interface CreateAdjustmentItemPayload {
  product_uuid: string;
  stock_uuid?: string;
  quantity: number;
  adjustment_type: 'increase' | 'decrease';
  purchase_price?: number;
}

export interface CreateAdjustmentPayload {
  branch_id: string;
  adjustment_type: AdjustmentType;
  reason: string;
  destination_branch_id?: string;
  connected_party_type?: string;
  connected_party_uuid?: string;
  items: CreateAdjustmentItemPayload[];
}

// ─── Legacy types (kept for backward compatibility with product page) ──────────
export interface StockLevel {
  id: string;
  uuid: string;
  productId: string;
  branchId: string;
  quantity: number;
  minAlertLevel: number;
  lastStockUpdate: string;
  product?: Product;
}

// ─── DTOs for product management (used on products page) ──────────────────────
export interface CreateProductDTO {
  product_code?: string;
  name: string;
  unit: string;
  category_uuid: string;
  sub_category_uuid?: string;
  brand_uuid?: string;
  sku?: string;
  barcode?: string;
  slug?: string;
  description?: string;
  is_expiry_enabled?: boolean;
  is_warranty_enabled?: boolean;
  is_installment_enabled?: boolean;
  expiry_alert_days?: number;
  low_stock_threshold?: number;
}

export interface UpdateProductDTO extends Partial<CreateProductDTO> {}

export interface CreateCategoryDTO {
  category_code?: string;
  name: string;
  description?: string;
}

export interface UpdateCategoryDTO extends Partial<CreateCategoryDTO> {}

export interface CreateBrandDTO {
  brand_code?: string;
  name: string;
  description?: string;
}

export interface UpdateBrandDTO extends Partial<CreateBrandDTO> {}

export interface CreateSubcategoryDTO {
  sub_category_code?: string;
  category_uuid: string;
  name: string;
  description?: string;
}

export interface UpdateSubcategoryDTO extends Partial<CreateSubcategoryDTO> {}
