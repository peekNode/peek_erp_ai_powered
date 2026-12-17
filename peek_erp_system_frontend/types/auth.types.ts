export interface User {
  id?: string;
  uuid: string;
  username: string;
  email: string;
  firstName?: string; // legacy
  lastName?: string; // legacy
  first_name: string; // ⚡ Backend field
  last_name: string; // ⚡ Backend field
  phone?: string | null;
  user_code?: string; // ⚡ Backend field
  account_type?: 'internal' | 'external' | 'system'; // ⚡ Backend field
  avatarUrl?: string;
  status: 'active' | 'inactive' | 'locked' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'; // Support both
  lastLogin?: string;
  last_login_at?: string; // ⚡ Backend field
  created_at: string; // ⚡ Backend field
  updated_at: string; // ⚡ Backend field
  createdAt?: string; // frontend alias (legacy)
  updatedAt?: string; // frontend alias (legacy)
}

export interface AuthUser extends User {
  roles: string[];
  permissions: string[];
  /** Modules the plan of the business does not include, such as "installments" */
  lockedModules?: string[];
  userRoles?: {
    uuid: string;
    is_active: boolean;
    is_deleted?: boolean;
    role: {
      uuid: string;
      name: string;
      role_type: string;
      priority: number;
      permissions?: { name?: string }[];
    };
  }[];
  /** From /auth/me nested `security` */
  lastPasswordChangedAt?: string | null;
  lastLogoutAt?: string | null;
  twoFactorEnabled?: boolean;
  passwordChangeRequired?: boolean;
}

export interface AuthResponse {
  user?: AuthUser;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: AuthResponse;
}
