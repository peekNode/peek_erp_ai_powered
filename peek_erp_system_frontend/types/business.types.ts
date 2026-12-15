export interface Business {
  id: string;
  uuid: string;
  name: string;
  slug?: string;
  legalName?: string;
  registrationNumber?: string;
  taxId?: string;
  industryType?: string;
  defaultCurrency?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  logoUrl?: string;
  website?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  settings?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface Branch {
  id: string;
  uuid: string;
  businessId: string;
  name: string;
  code?: string;
  slug?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  isMain: boolean;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  settings?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface UserBusinessContext {
  activeBusiness: Business | null;
  activeBranch: Branch | null;
  availableBusinesses: Business[];
  availableBranches: Branch[];
}
