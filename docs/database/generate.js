#!/usr/bin/env node
'use strict';

/**
 * Writes core-system.md, core-business.md, ai.md and notification.md from the running database.
 *   node docs/database/generate.js
 * Only reads the structure, never the data. Texts come from describe.js.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { COMMON, DATABASES } = require('./describe');

const ROOT = path.join(__dirname, '..', '..');
/** In nearly every table; explained once in the README. */
const STANDARD = ['created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by', 'deleted_by'];
/** Links to the core-system database, recognised by name. */
const OUTSIDE = [[/^business_(id|uuid)$/, 'business'], [/^(destination_)?branch_(id|uuid|ids)$/, 'branches'], [/^(user_id|requested_by|decided_by|\w+_by)$/, 'users']];

const query = (db, sql) =>
  JSON.parse(execFileSync('docker', ['compose', 'exec', '-T', 'postgres', 'psql', '-U', process.env.POSTGRES_USER || 'peek', '-d', db, '-At', '-c',
    `SELECT COALESCE(json_agg(t), '[]') FROM (${sql}) t`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }));

function structure(db, schema) {
  const inSchema = `JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = '${schema}' AND c.relkind = 'r'`;
  const columns = query(db, `SELECT c.relname AS table, a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull AS required,
      (SELECT json_agg(enumlabel ORDER BY enumsortorder) FROM pg_enum WHERE enumtypid = a.atttypid) AS options
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid AND a.attnum > 0 AND NOT a.attisdropped ${inSchema} ORDER BY c.relname, a.attnum`);
  const keys = query(db, `SELECT c.relname AS table, k.contype AS kind, f.relname AS target, k.confdeltype AS on_delete, pg_get_constraintdef(k.oid) AS def,
      (SELECT json_agg(a.attname ORDER BY array_position(k.conkey, a.attnum)) FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum = ANY (k.conkey)) AS columns
    FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid LEFT JOIN pg_class f ON f.oid = k.confrelid ${inSchema}`);
  const indexes = query(db, `SELECT c.relname AS table, i.indisunique AS is_unique, regexp_replace(pg_get_indexdef(i.indexrelid), '^.* USING \\w+ ', '') AS def
    FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid ${inSchema} AND NOT i.indisprimary ORDER BY 1, 3`);
  return { columns, keys, indexes };
}

const shortType = (t) => t.replace('character varying', 'varchar').replace('timestamp with time zone', 'timestamptz')
  .replace('double precision', 'double').replace(/^character\(/, 'char(').replace(/^(public\.)?"?enum_\w+"?$/, 'enum');
const ON_DELETE = { c: 'deleted with it', n: 'emptied when it is deleted', r: 'blocks deleting', a: 'blocks deleting', d: 'reset when it is deleted' };
const anchor = (t) => t.toLowerCase().replace(/[^a-z0-9_ -]/g, '').replace(/ /g, '-');

function document(database) {
  const schema = database.schema || 'public';
  const { columns, keys, indexes } = structure(database.db, schema);
  const tables = new Map();
  for (const c of columns) tables.set(c.table, [...(tables.get(c.table) || []), c]);

  const described = database.areas.flatMap((a) => Object.keys(a.tables));
  const missing = [...tables.keys()].filter((t) => !described.includes(t));
  const gone = described.filter((t) => !tables.has(t));
  if (missing.length || gone.length) throw new Error(`${database.file}: describe ${missing.join(', ') || 'nothing'}; remove ${gone.join(', ') || 'nothing'}`);

  const linksOf = (table) => tables.get(table).flatMap((c) => {
    const fk = keys.find((k) => k.table === table && k.kind === 'f' && k.columns.length === 1 && k.columns[0] === c.name);
    if (fk) return [{ column: c.name, target: fk.target, enforced: true, required: c.required, onDelete: ON_DELETE[fk.on_delete] }];
    const own = database.links[table]?.[c.name];
    if (own) return own.map(([target, when]) => ({ column: c.name, target, when, enforced: false, required: false }));
    const outside = database.db !== 'peek_erp_core_system' && OUTSIDE.find(([pattern]) => pattern.test(c.name));
    return outside ? [{ column: c.name, target: outside[1], outside: true, enforced: false }] : [];
  });
  const isUnique = (table, column) => keys.some((k) => k.table === table && 'pu'.includes(k.kind) && k.columns.length === 1 && k.columns[0] === column);

  // Solid line = enforced by the database, dashed = kept correct by the app only
  const diagram = (names) => {
    const lines = ['```mermaid', 'erDiagram'];
    for (const table of names) {
      const links = linksOf(table).filter((l) => !l.outside);
      const primary = keys.find((k) => k.table === table && k.kind === 'p')?.columns || [];
      for (const l of links) {
        const left = l.required ? '||' : '|o';
        const right = isUnique(table, l.column) ? 'o|' : 'o{';
        lines.push(`  ${l.target.replace('.', '_')} ${left}${l.enforced ? '--' : '..'}${right} ${table} : "${l.column}"`);
      }
      const shown = tables.get(table).filter((c) => primary.includes(c.name) || links.some((l) => l.column === c.name)
        || /^(name|status|quantity|amount|total_amount|available_quantity|type|value|key|provider|feature|\w+_(no|type|code))$/.test(c.name));
      lines.push(`  ${table} {`);
      for (const c of shown) {
        const marks = [primary.includes(c.name) && 'PK', links.some((l) => l.column === c.name && l.enforced) && 'FK', !primary.includes(c.name) && isUnique(table, c.name) && 'UK'].filter(Boolean);
        lines.push(`    ${shortType(c.type).replace(/\(.*\)|\[\]/g, '')} ${c.name}${marks.length ? ` ${marks.join(', ')}` : ''}`);
      }
      lines.push('  }');
    }
    return [...lines, '```'].join('\n');
  };

  const section = (table, [text, own]) => {
    const meanings = Object.fromEntries(own.split(/;\s+(?=\w+: )/).filter(Boolean).map((x) => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 2)]));
    const unknown = Object.keys(meanings).filter((m) => !tables.get(table).some((c) => c.name === m));
    if (unknown.length) throw new Error(`${table}: no such column ${unknown.join(', ')}`);
    const links = linksOf(table);
    const checks = keys.filter((k) => k.table === table && k.kind === 'c');
    const primary = keys.find((k) => k.table === table && k.kind === 'p')?.columns || [];
    const standard = tables.get(table).filter((c) => STANDARD.includes(c.name) && !meanings[c.name]);
    const rows = tables.get(table).filter((c) => !standard.includes(c)).map((c) => {
      const meaning = meanings[c.name] || COMMON[c.name];
      if (!meaning) throw new Error(`${table}.${c.name} has no description`);
      const check = checks.find((k) => k.columns?.length === 1 && k.columns[0] === c.name);
      const options = c.options || (check && [...check.def.matchAll(/'([^']+)'::/g)].map((m) => m[1]));
      const target = links.filter((l) => l.column === c.name).map((l) => {
        const other = l.outside ? `[${l.target}](core-system.md#${l.target})` : l.target.startsWith('public.') ? `[${l.target.slice(7)}](core-business.md#${l.target.slice(7)})` : `[${l.target}](#${l.target})`;
        return `${l.enforced ? '→' : '⇢'} ${other}${l.when ? ` for ${l.when}` : ''}${l.onDelete ? `, ${l.onDelete}` : ''}`;
      });
      const key = [primary.includes(c.name) && '**PK**', !primary.includes(c.name) && isUnique(table, c.name) && 'unique', ...target].filter(Boolean).join('<br>');
      return `| \`${c.name}\` | ${shortType(c.type)} | ${c.required ? 'yes' : ''} | ${key} | ${meaning}${options?.length ? `: ${options.map((o) => `\`${o}\``).join(', ')}` : ''} |`;
    });
    const unique = [...new Set(indexes.filter((i) => i.table === table).map((i) => `${i.is_unique ? 'unique ' : ''}\`${i.def.replace(/::\w+( \w+)*/g, '')}\``))];
    return [
      `#### ${table}`, '', text, '', '| Column | Type | Required | Key / link | Meaning |', '|---|---|---|---|---|', ...rows, '',
      ...(standard.length ? [`Standard columns: ${standard.map((c) => `\`${c.name}\``).join(', ')}`, ''] : []),
      ...(unique.length ? [`Indexes: ${unique.join(' · ')}`, ''] : []),
    ].join('\n');
  };

  const out = [
    '<!-- Written by generate.js. Change describe.js instead of this file. -->', `# ${database.title}`, '', database.intro, '',
    `Database \`${database.db}\`, schema \`${schema}\`, ${tables.size} tables. [Back to the overview](README.md)`, '',
    '- **→** link enforced by the database (solid line) · **⇢** link kept correct by the app only (dashed line)',
    '- Diagrams show keys and main columns; the tables below them show everything.', '',
    '| Area | Tables |', '|---|---|',
    ...database.areas.map((a) => `| [${a.title}](#${anchor(a.title)}) | ${Object.keys(a.tables).map((t) => `[${t}](#${t.toLowerCase()})`).join(', ')} |`), '',
    ...database.areas.flatMap((a) => [`## ${a.title}`, '', ...(a.text ? [a.text, ''] : []), diagram(Object.keys(a.tables)), '', ...Object.entries(a.tables).map(([t, d]) => section(t, d))]),
  ];
  fs.writeFileSync(path.join(__dirname, database.file), `${out.join('\n').trimEnd()}\n`);
  console.log(`${database.file}: ${tables.size} tables, ${columns.length} columns, ${keys.filter((k) => k.kind === 'f').length} enforced links`);
}

DATABASES.forEach(document);
