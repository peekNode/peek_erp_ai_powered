import type { Customer } from './crm.types';
import type { CreateNonStockSaleItemPayload, SaleMeta } from './sales.types';

export type QuotationStatus = 'open' | 'converted' | 'cancelled';

export interface QuotationItem {
  uuid: string;
  stock_uuid?: string | null;
  product_uuid?: string | null;
  name: string;
  sku?: string | null;
  unit?: string | null;
  quantity: number;
  selling_price: number;
  discount_per_unit: number;
  cost_per_unit?: number | null;
  stock?: {
    available_quantity: number;
    selling_price?: number;
    min_price: number;
    purchase_price: number;
    expiry_date?: string | null;
  } | null;
}

export interface Quotation {
  uuid: string;
  quotation_no: string;
  customer_uuid?: string | null;
  customer_name?: string | null;
  customer?: Customer | null;
  gross_amount: number;
  total_discount: number;
  total_amount: number;
  valid_until: string;
  notes?: string | null;
  with_signature: boolean;
  status: QuotationStatus;
  sale_uuid?: string | null;
  createdAt: string;
  items?: QuotationItem[];
}

export interface CreateQuotationPayload {
  customer_uuid?: string | null;
  customer_name?: string | null;
  valid_until: string;
  notes?: string | null;
  with_signature: boolean;
  items: { stock_uuid: string; quantity: number; selling_price: number; discount_per_unit: number }[];
  non_stock_items: CreateNonStockSaleItemPayload[];
}

export interface QuotationList {
  quotations: Quotation[];
  meta: SaleMeta;
}
