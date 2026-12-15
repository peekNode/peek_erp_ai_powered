/**
 * PeekERP — minimal system seed (single entry point)
 *
 * Creates only:
 *   • Internal system user + system role (if missing)
 *   • `super_admin` role + hierarchy link system → super_admin (if missing)
 *   • Super admin login user (see SUPER_ADMIN_* below)
 *
 * Data files (no hard-coded permission matrices / plans):
 *   • data/permissions/all_permissions.json
 *   • data/permissions/permission_groups.json
 *   • data/permissions/group_permissions.json
 *   • data/settings/categories.json
 *   • data/settings/settings.json
 *
 * Role permissions: only `system` and `super_admin` receive every permission
 * loaded from JSON (so the super admin can sign in and manage the rest via UI).
 *
 * Prerequisites: core-system migrations applied; PostgreSQL env in apps/core-system/.env
 *
 * Usage (from peek_erp_system_backend/):
 *   node scripts/seed-system-complete.js
 */

'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const randomUUID = () => crypto.randomUUID();

const REPO_ROOT = path.resolve(__dirname, '..');
const CORE_SYSTEM_ROOT = path.join(REPO_ROOT, 'apps', 'core-system');

const PERMISSIONS_JSON = path.join(REPO_ROOT, 'data', 'permissions', 'all_permissions.json');
const PERMISSION_GROUPS_JSON = path.join(REPO_ROOT, 'data', 'permissions', 'permission_groups.json');
const GROUP_PERMISSIONS_JSON = path.join(REPO_ROOT, 'data', 'permissions', 'group_permissions.json');

const SETTINGS_CATEGORIES_JSON = path.join(REPO_ROOT, 'data', 'settings', 'categories.json');
const SETTINGS_DEFINITIONS_JSON = path.join(REPO_ROOT, 'data', 'settings', 'settings.json');

const SUPER_ADMIN_EMAIL = 'k.super@admin.local';
const SUPER_ADMIN_PASSWORD = 'Kisho@1234';
const SUPER_ADMIN_USERNAME = 'k_super_admin';

require('dotenv').config({ path: path.join(CORE_SYSTEM_ROOT, '.env') });

// Hoisted workspace deps live under peek_erp_system_backend/node_modules; avoid a brittle path into apps/core-system/node_modules.
const { Sequelize } = require('sequelize');
const bcrypt = require('bcrypt');

const dbUser = process.env.DB_USER || process.env.CORE_SYSTEM_DB_USER;
const dbPassword = process.env.DB_PASSWORD || process.env.CORE_SYSTEM_DB_PASSWORD;
const dbName = process.env.DB_NAME || process.env.CORE_SYSTEM_DB_NAME;
const dbHost = process.env.DB_HOST || process.env.CORE_SYSTEM_DB_HOST || 'localhost';
const dbPort = process.env.DB_PORT || process.env.CORE_SYSTEM_DB_PORT || 5432;

if (!dbUser || !dbName) {
  console.error('Missing DB_USER / DB_NAME. Check apps/core-system/.env');
  process.exit(1);
}

const sequelize = new Sequelize(dbName, dbUser, dbPassword, {
  host: dbHost,
  port: dbPort,
  dialect: 'postgres',
  logging: false,
});

function log(msg) {
  console.log(`[seed] ${msg}`);
}

async function getSystemUserUuid() {
  const [rows] = await sequelize.query(
    `SELECT uuid FROM users WHERE email = 'system@internal.local' LIMIT 1`,
  );
  return rows[0]?.uuid || null;
}

async function bootstrapSystemUserAndRole() {
  let systemUserUuid = await getSystemUserUuid();
  const now = new Date();

  if (!systemUserUuid) {
    systemUserUuid = randomUUID();
    log('Creating system user…');
    await sequelize.query(
      `INSERT INTO users (uuid, user_code, username, email, first_name, last_name, account_type, status, is_deleted, created_by, created_at, updated_at)
       VALUES (:uuid, 'USR-00000001', 'system', 'system@internal.local', 'System', 'Account', 'system', 'active', false, :uuid, :now, :now)`,
      { replacements: { uuid: systemUserUuid, now } },
    );
  } else {
    log('System user already exists.');
  }

  const [[systemRoleRow]] = await sequelize.query(
    `SELECT uuid FROM roles WHERE role_code = 'ROLE-00000001' LIMIT 1`,
  );
  let systemRoleUuid = systemRoleRow?.uuid;

  if (!systemRoleUuid) {
    systemRoleUuid = randomUUID();
    log('Creating system role…');
    await sequelize.query(
      `INSERT INTO roles (uuid, role_code, name, description, role_type, priority, is_active, created_by, created_at, updated_at)
       VALUES (:uuid, 'ROLE-00000001', 'System', 'Built-in system role', 'system', 0, true, :creator, :now, :now)`,
      { replacements: { uuid: systemRoleUuid, creator: systemUserUuid, now } },
    );
  }

  const [[ur]] = await sequelize.query(
    `SELECT uuid FROM user_roles WHERE user_uuid = :u AND role_uuid = :r AND branch_uuid IS NULL LIMIT 1`,
    { replacements: { u: systemUserUuid, r: systemRoleUuid } },
  );
  if (!ur) {
    log('Linking system user ↔ system role…');
    await sequelize.query(
      `INSERT INTO user_roles (uuid, user_uuid, role_uuid, branch_uuid, assigned_at, assigned_by, expires_at, is_active, is_deleted, created_at, updated_at)
       VALUES (:uuid, :user, :role, NULL, :now, :user, NULL, true, false, :now, :now)`,
      { replacements: { uuid: randomUUID(), user: systemUserUuid, role: systemRoleUuid, now } },
    );
  }

  const [[sec]] = await sequelize.query(
    `SELECT uuid FROM user_security WHERE user_uuid = :u LIMIT 1`,
    { replacements: { u: systemUserUuid } },
  );
  if (!sec) {
    log('Creating user_security for system user…');
    const hash = await bcrypt.hash('sYst3m!B00tStr4p2026', 12);
    await sequelize.query(
      `INSERT INTO user_security (uuid, user_uuid, password_hash, two_factor_enabled, failed_login_count, password_change_required, created_by, created_at, updated_at)
       VALUES (:uuid, :user, :hash, false, 0, true, :user, :now, :now)`,
      { replacements: { uuid: randomUUID(), user: systemUserUuid, hash, now } },
    );
  }

  return { systemUserUuid, systemRoleUuid };
}

async function ensureSuperAdminRole(systemUserUuid, systemRoleUuid) {
  const now = new Date();
  log('Ensuring super_admin role + system → super_admin hierarchy…');

  const [[existing]] = await sequelize.query(
    `SELECT uuid FROM roles WHERE role_type = 'super_admin' LIMIT 1`,
  );
  let superAdminUuid = existing?.uuid;

  if (!superAdminUuid) {
    const newId = randomUUID();
    await sequelize.query(
      `INSERT INTO roles (uuid, role_code, name, description, role_type, priority, is_active, created_by, created_at, updated_at)
       VALUES (:uuid, 'ROLE-00000002', 'Super Admin', 'Full platform access', 'super_admin', 1, true, :creator, :now, :now)
       ON CONFLICT (role_code) DO NOTHING`,
      { replacements: { uuid: newId, creator: systemUserUuid, now } },
    );
  }
  const [[resolved]] = await sequelize.query(`SELECT uuid FROM roles WHERE role_type = 'super_admin' LIMIT 1`);
  superAdminUuid = resolved?.uuid;
  if (!superAdminUuid) throw new Error('Could not resolve super_admin role uuid');

  const [[link]] = await sequelize.query(
    `SELECT 1 AS x FROM roles_hierarchy WHERE parent_role_uuid = :p AND child_role_uuid = :c LIMIT 1`,
    { replacements: { p: systemRoleUuid, c: superAdminUuid } },
  );
  if (!link) {
    await sequelize.query(
      `INSERT INTO roles_hierarchy (uuid, parent_role_uuid, child_role_uuid, created_at, updated_at)
       VALUES (:uuid, :p, :c, :now, :now)`,
      { replacements: { uuid: randomUUID(), p: systemRoleUuid, c: superAdminUuid, now } },
    );
  }

  return superAdminUuid;
}

function readJsonArray(filePath, key) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing data file: ${filePath}`);
  }
  const doc = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const arr = key ? doc[key] : doc;
  if (!Array.isArray(arr)) {
    throw new Error(`Invalid JSON structure in ${filePath} (expected array${key ? ` at .${key}` : ''})`);
  }
  return arr;
}

async function upsertPermissionsFromJson(systemUserUuid) {
  const list = readJsonArray(PERMISSIONS_JSON, 'permissions');
  const now = new Date();
  log(`Upserting ${list.length} permissions from all_permissions.json…`);

  for (const p of list) {
    const permission_code = String(p.name || '').toUpperCase();
    if (!permission_code || permission_code.split(':').length !== 4) continue;

    const layer = String(p.layer || permission_code.split(':')[0] || 'BACKEND').toUpperCase();
    const module = String(p.module || '').toLowerCase();
    const resource = String(p.resource || '').toLowerCase();
    const action = String(p.action || '').toLowerCase();
    const description = (p.description && String(p.description).trim()) || permission_code;

    await sequelize.query(
      `
      INSERT INTO permissions
        (uuid, permission_code, layer, module, resource, action, description, is_active, is_deleted, created_by, created_at, updated_at)
      VALUES
        (:uuid, :permission_code, :layer, :module, :resource, :action, :description, true, false, :created_by, :created_at, :updated_at)
      ON CONFLICT (permission_code)
      DO UPDATE SET
        layer = EXCLUDED.layer,
        module = EXCLUDED.module,
        resource = EXCLUDED.resource,
        action = EXCLUDED.action,
        description = EXCLUDED.description,
        is_active = true,
        is_deleted = false,
        updated_at = EXCLUDED.updated_at
      `,
      {
        replacements: {
          uuid: randomUUID(),
          permission_code,
          layer,
          module,
          resource,
          action,
          description,
          created_by: systemUserUuid,
          created_at: now,
          updated_at: now,
        },
      },
    );
  }
}

async function seedPermissionGroupsFromJson() {
  const groups = readJsonArray(PERMISSION_GROUPS_JSON, 'groups');
  const now = new Date();
  log(`Upserting ${groups.length} permission groups from permission_groups.json…`);

  for (const g of groups) {
    const name = g.group_name || g.name;
    if (!name) continue;
    await sequelize.query(
      `
      INSERT INTO permission_groups (uuid, name, description, created_at, updated_at)
      VALUES (:uuid, :name, :description, :now, :now)
      ON CONFLICT (name)
      DO UPDATE SET
        description = EXCLUDED.description,
        updated_at = EXCLUDED.updated_at,
        deleted_at = NULL
      `,
      {
        replacements: {
          uuid: randomUUID(),
          name,
          description: g.description || null,
          now,
        },
      },
    );
  }
}

async function seedGroupPermissionsFromJson() {
  const doc = JSON.parse(fs.readFileSync(GROUP_PERMISSIONS_JSON, 'utf8'));
  const mappings = doc.mappings;
  if (!Array.isArray(mappings)) throw new Error('group_permissions.json: expected .mappings array');

  const [permRows] = await sequelize.query(
    `SELECT uuid, permission_code FROM permissions WHERE is_active = true AND is_deleted = false`,
  );
  const codeToUuid = Object.fromEntries(permRows.map((r) => [r.permission_code, r.uuid]));

  const [groupRows] = await sequelize.query(`SELECT uuid, name FROM permission_groups WHERE deleted_at IS NULL`);
  const nameToGroupUuid = Object.fromEntries(groupRows.map((r) => [r.name, r.uuid]));

  const now = new Date();
  let n = 0;
  for (const m of mappings) {
    const groupUuid = nameToGroupUuid[m.group_name];
    if (!groupUuid) {
      console.warn(`[seed] group_permissions: unknown group "${m.group_name}"`);
      continue;
    }
    for (const code of m.permissions || []) {
      const permUuid = codeToUuid[code];
      if (!permUuid) {
        console.warn(`[seed] group_permissions: unknown permission "${code}"`);
        continue;
      }
      await sequelize.query(
        `
        INSERT INTO group_permissions (uuid, group_uuid, permission_uuid, created_at, updated_at)
        VALUES (:uuid, :group_uuid, :permission_uuid, :now, :now)
        ON CONFLICT (group_uuid, permission_uuid)
        DO UPDATE SET updated_at = EXCLUDED.updated_at, deleted_at = NULL
        `,
        {
          replacements: {
            uuid: randomUUID(),
            group_uuid: groupUuid,
            permission_uuid: permUuid,
            now,
          },
        },
      );
      n += 1;
    }
  }
  log(`Upserted ${n} group_permission rows from group_permissions.json`);
}

async function assignAllPermissionsToSystemRoles(systemUserUuid) {
  const now = new Date();
  const [roles] = await sequelize.query(
    `SELECT uuid, role_type FROM roles WHERE role_type IN ('system','super_admin')`,
  );
  const roleUuids = roles.map((r) => r.uuid);
  if (roleUuids.length === 0) {
    throw new Error('No system/super_admin roles found');
  }

  const [perms] = await sequelize.query(`SELECT uuid FROM permissions WHERE is_deleted = false`);

  await sequelize.query(
    `DELETE FROM role_permissions WHERE role_uuid IN (SELECT uuid FROM roles WHERE role_type IN ('system','super_admin'))`,
  );

  let count = 0;
  for (const roleUuid of roleUuids) {
    for (const { uuid: permUuid } of perms) {
      await sequelize.query(
        `INSERT INTO role_permissions (uuid, role_uuid, permission_uuid, created_by, created_at, updated_at)
         VALUES (:uuid, :role_uuid, :permission_uuid, :created_by, :now, :now)`,
        {
          replacements: {
            uuid: randomUUID(),
            role_uuid: roleUuid,
            permission_uuid: permUuid,
            created_by: systemUserUuid,
            now,
          },
        },
      );
      count += 1;
    }
  }
  log(`Assigned ${count} role_permission rows (system + super_admin × all permissions).`);
}

async function seedSuperAdmin(systemUserUuid) {
  const now = new Date();
  const passwordHash = await bcrypt.hash(SUPER_ADMIN_PASSWORD, 12);

  const [[existing]] = await sequelize.query(`SELECT uuid FROM users WHERE email = :email LIMIT 1`, {
    replacements: { email: SUPER_ADMIN_EMAIL },
  });

  let userUuid = existing?.uuid;

  if (!userUuid) {
    userUuid = randomUUID();
    log(`Creating super admin user ${SUPER_ADMIN_EMAIL}…`);
    await sequelize.query(
      `INSERT INTO users (uuid, user_code, username, email, first_name, last_name, account_type, status, is_deleted, created_by, created_at, updated_at)
       VALUES (:uuid, :code, :username, :email, 'Super', 'Administrator', 'internal', 'active', false, :creator, :now, :now)`,
      {
        replacements: {
          uuid: userUuid,
          code: `USR-SUPER-${String(Date.now()).slice(-6)}`,
          username: SUPER_ADMIN_USERNAME,
          email: SUPER_ADMIN_EMAIL,
          creator: systemUserUuid,
          now,
        },
      },
    );
  } else {
    log('Super admin user exists; updating password…');
    await sequelize.query(
      `UPDATE users SET first_name = 'Super', last_name = 'Administrator', status = 'active', updated_at = :now, updated_by = :sys WHERE uuid = :u`,
      { replacements: { now, sys: systemUserUuid, u: userUuid } },
    );
  }

  const [[sec]] = await sequelize.query(`SELECT uuid FROM user_security WHERE user_uuid = :u LIMIT 1`, {
    replacements: { u: userUuid },
  });
  if (!sec) {
    await sequelize.query(
      `INSERT INTO user_security (uuid, user_uuid, password_hash, two_factor_enabled, failed_login_count, password_change_required, created_by, created_at, updated_at)
       VALUES (:uuid, :user, :hash, false, 0, false, :sys, :now, :now)`,
      { replacements: { uuid: randomUUID(), user: userUuid, hash: passwordHash, sys: systemUserUuid, now } },
    );
  } else {
    await sequelize.query(
      `UPDATE user_security SET password_hash = :hash, password_change_required = false, failed_login_count = 0, lockout_until = NULL, updated_at = :now WHERE user_uuid = :u`,
      { replacements: { hash: passwordHash, now, u: userUuid } },
    );
  }

  const [[superRole]] = await sequelize.query(
    `SELECT uuid FROM roles WHERE role_type = 'super_admin' ORDER BY priority ASC LIMIT 1`,
  );
  const superRoleUuid = superRole?.uuid;
  if (!superRoleUuid) throw new Error('super_admin role missing');

  const [[ur]] = await sequelize.query(
    `SELECT uuid FROM user_roles WHERE user_uuid = :u AND role_uuid = :r AND branch_uuid IS NULL LIMIT 1`,
    { replacements: { u: userUuid, r: superRoleUuid } },
  );
  if (!ur) {
    await sequelize.query(
      `INSERT INTO user_roles (uuid, user_uuid, role_uuid, branch_uuid, assigned_at, assigned_by, expires_at, is_active, is_deleted, created_at, updated_at)
       VALUES (:uuid, :user, :role, NULL, :now, :sys, NULL, true, false, :now, :now)`,
      { replacements: { uuid: randomUUID(), user: userUuid, role: superRoleUuid, sys: systemUserUuid, now } },
    );
    log('Linked super admin user to super_admin role.');
  }
}

function stableCategoryUuid(name) {
  const h = crypto.createHash('sha256').update(`peek-erp:settings_category:${name}`).digest();
  const b = h.subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = b.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function seedSettingsFromJson(systemUserUuid) {
  if (!fs.existsSync(SETTINGS_CATEGORIES_JSON) || !fs.existsSync(SETTINGS_DEFINITIONS_JSON)) {
    log('Skipping settings (categories.json or settings.json missing).');
    return;
  }

  const categories = JSON.parse(fs.readFileSync(SETTINGS_CATEGORIES_JSON, 'utf8'));
  const definitions = JSON.parse(fs.readFileSync(SETTINGS_DEFINITIONS_JSON, 'utf8'));
  const now = new Date();

  const nameToUuid = {};
  for (const c of categories) {
    const catUuid = stableCategoryUuid(c.name);
    nameToUuid[c.name] = catUuid;
    await sequelize.query(
      `
      INSERT INTO settings_category (uuid, name, description, created_by, created_at, updated_at)
      VALUES (:uuid, :name, :description, :creator, :now, :now)
      ON CONFLICT (name)
      DO UPDATE SET description = EXCLUDED.description, updated_at = EXCLUDED.updated_at, deleted_at = NULL
      `,
      {
        replacements: {
          uuid: catUuid,
          name: c.name,
          description: c.description || null,
          creator: systemUserUuid,
          now,
        },
      },
    );
  }

  const [dbCats] = await sequelize.query(
    `SELECT uuid, name FROM settings_category WHERE deleted_at IS NULL`,
  );
  const dbNameToUuid = Object.fromEntries(dbCats.map((r) => [r.name, r.uuid]));

  log(`Upserting ${definitions.length} settings from settings.json…`);
  for (const s of definitions) {
    const categoryUuid = dbNameToUuid[s.category] || nameToUuid[s.category];
    if (!categoryUuid) {
      console.warn(`[seed] skip setting ${s.key}: unknown category "${s.category}"`);
      continue;
    }
    await sequelize.query(
      `
      INSERT INTO settings (
        uuid, category_uuid, key, label, data_type, default_value, validation_rules,
        is_user_level, is_business_level, is_branch_level, is_secret, is_system,
        created_by, created_at, updated_at
      ) VALUES (
        :uuid, :category_uuid, :key, :label, :data_type, :default_value, CAST(:validation_rules AS JSON),
        :is_user_level, :is_business_level, :is_branch_level, :is_secret, :is_system,
        :creator, :now, :now
      )
      ON CONFLICT (category_uuid, key)
      DO UPDATE SET
        label = EXCLUDED.label,
        data_type = EXCLUDED.data_type,
        default_value = EXCLUDED.default_value,
        validation_rules = EXCLUDED.validation_rules,
        is_user_level = EXCLUDED.is_user_level,
        is_business_level = EXCLUDED.is_business_level,
        is_branch_level = EXCLUDED.is_branch_level,
        is_secret = EXCLUDED.is_secret,
        is_system = EXCLUDED.is_system,
        updated_at = EXCLUDED.updated_at
      `,
      {
        replacements: {
          uuid: s.uuid,
          category_uuid: categoryUuid,
          key: s.key,
          label: s.label,
          data_type: s.data_type,
          default_value: s.default_value,
          validation_rules: s.validation_rules ? JSON.stringify(s.validation_rules) : null,
          is_user_level: s.is_user_level,
          is_business_level: s.is_business_level,
          is_branch_level: s.is_branch_level,
          is_secret: s.is_secret,
          is_system: s.is_system,
          creator: systemUserUuid,
          now,
        },
      },
    );
  }
}

async function main() {
  log('Connecting…');
  await sequelize.authenticate();

  const { systemUserUuid, systemRoleUuid } = await bootstrapSystemUserAndRole();
  await ensureSuperAdminRole(systemUserUuid, systemRoleUuid);

  await upsertPermissionsFromJson(systemUserUuid);
  await seedPermissionGroupsFromJson();
  await seedGroupPermissionsFromJson();
  await assignAllPermissionsToSystemRoles(systemUserUuid);

  await seedSuperAdmin(systemUserUuid);
  await seedSettingsFromJson(systemUserUuid);

  await sequelize.close();
  log('Done.');
  console.log('\n── Super admin (human) ───────────────────────────');
  console.log(`   Email:    ${SUPER_ADMIN_EMAIL}`);
  console.log(`   Password: ${SUPER_ADMIN_PASSWORD}`);
  console.log('──────────────────────────────────────────────────\n');
}

main().catch((err) => {
  console.error('[seed] FAILED:', err.message);
  console.error(err);
  sequelize.close().finally(() => process.exit(1));
});
