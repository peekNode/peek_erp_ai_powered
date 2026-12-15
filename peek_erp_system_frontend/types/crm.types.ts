export interface CustomerLoyalty {
  uuid: string;
  points_balance: number;
  redeemed_points: number;
}

export interface Customer {
  uuid: string;
  customer_code: string;
  business_id: string;
  branch_id?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  badge?: string | null;
  loyalty?: CustomerLoyalty | null;
  created_at: string;
  updated_at: string;
}

export interface SupplierContract {
  uuid: string;
  contract_code: string;
  supplier_uuid: string;
  start_date: string;
  end_date: string;
  version: number;
  status: 'active' | 'expired' | 'cancelled';
  cancel_reason?: string | null;
  createdAt?: string;
  created_at?: string;
}

export interface Supplier {
  uuid: string;
  supplier_code: string;
  business_id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  status: 'active' | 'inactive';
  contracts?: SupplierContract[];
  createdAt?: string;
  created_at?: string;
}
