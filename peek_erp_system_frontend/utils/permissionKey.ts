export function buildPermissionKey(moduleName?: string, resource?: string, action?: string): string {
  const mod = (moduleName || '').trim().toLowerCase();
  const res = (resource || '').trim().toLowerCase();
  const act = (action || '').trim().toLowerCase();

  if (!mod || !res || !act) return '';
  return `${mod}:${res}:${act}`;
}

export function normalizePermissionKey(permission: string): string {
  return (permission || '').trim().toLowerCase();
}

export function normalizePermissionList(permissions: string[] | undefined): string[] {
  if (!permissions?.length) return [];

  return Array.from(
    new Set(
      permissions
        .map((permission) => normalizePermissionKey(permission))
        .filter(Boolean),
    ),
  ).sort();
}

export function toPermissionKey(permission: {
  permission_code?: string;
  module?: string;
  resource?: string;
  action?: string;
}): string {
  const fromCode = normalizePermissionKey(permission?.permission_code || '');
  if (fromCode) return fromCode;
  return buildPermissionKey(permission?.module, permission?.resource, permission?.action);
}
