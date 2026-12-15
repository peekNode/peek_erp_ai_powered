'use strict';

/**
 * A tool returns blocks. The same block is drawn on the screen (toUi: translated headings,
 * all rows) and given to the model (toModel: terse English text, first rows only), so the
 * two can never disagree and the model never pays for JSON keys.
 *
 * Column and metric keys double as translation keys (locales/*.json → labels).
 * Formats: text | num | money | pct | date
 */

const { LIMITS } = require('../config');
const { t, label, valueLabel, money, num, pct } = require('../locales');

const change = (now, before) => (before ? ((now - before) / Math.abs(before)) * 100 : null);
const round = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100);

/** items: [key, value, format, previous?] */
const metrics = (title, items) => ({
  type: 'metrics',
  title,
  items: items.map(([key, value, format = 'num', previous]) => ({
    key,
    value,
    format,
    ...(previous === undefined || previous === null ? {} : { previous, change: change(value, previous) }),
  })),
});

/** columns: 'product revenue:money change:pct' */
const table = (title, columns, rows, { total = rows.length, modelRows = LIMITS.llmRows } = {}) => ({
  type: 'table',
  title,
  columns: columns.split(' ').map((c) => {
    const [key, format = 'text'] = c.split(':');
    return { key, format };
  }),
  rows,
  total,
  modelRows,
});

/** Charts are for the screen; pass model: true when no table carries the same figures. */
const chart = (title, kind, x, series, rows, { format = 'money', model = false } = {}) => ({
  type: 'chart',
  title,
  chart: kind,
  x,
  series,
  format,
  rows,
  model,
});

const alerts = (items) => ({ type: 'alerts', title: 'alerts', items });

// ── For the model ────────────────────────────────────────────────────────────

function plain(value, format) {
  if (value === null || value === undefined || value === '') return '-';
  if (format === 'pct') return `${Math.round(value * 10) / 10}%`;
  if (typeof value === 'number') return String(round(value));
  return String(value).replace(/[|\n\r]+/g, ' ').slice(0, 80);
}

function toModel(blocks, currency) {
  return blocks
    .map((b) => {
      if (b.type === 'metrics') {
        return b.items
          .map((i) => {
            const before =
              i.previous === undefined
                ? ''
                : ` (before ${plain(i.previous, i.format)}${i.change === null ? '' : `, ${i.change >= 0 ? '+' : ''}${plain(i.change, 'pct')}`})`;
            return `${i.key}: ${plain(i.value, i.format)}${before}`;
          })
          .join('; ');
      }
      if (b.type === 'actions') {
        return `${b.items.length} drafts waiting for approval, NOTHING is carried out yet:\n${b.items.slice(0, LIMITS.llmRows).map((i) => `- ${i.text.replace(/[\n\r]+/g, ' ')}`).join('\n')}`;
      }
      if (b.type === 'alerts') {
        if (!b.items.length) return 'alerts: none';
        return b.items
          .slice(0, 8)
          .map((a) => `- ${a.priority}: ${t('en', `signals.${a.kind}`, a.params, currency)}`)
          .join('\n');
      }
      if (b.type === 'chart') {
        if (!b.model) return '';
        return lines(b.title, [b.x, ...b.series], b.rows.slice(-31), b.rows.length, () => b.format);
      }
      const shown = b.rows.slice(0, b.modelRows);
      const format = Object.fromEntries(b.columns.map((c) => [c.key, c.format]));
      return lines(b.title, b.columns.map((c) => c.key), shown, b.total, (k) => format[k]);
    })
    .filter(Boolean)
    .join('\n');
}

function lines(title, keys, rows, total, formatOf) {
  if (!rows.length) return `${title}: no records`;
  const more = total > rows.length ? ` (${rows.length} of ${total})` : '';
  return [`${title}${more}:`, keys.join('|'), ...rows.map((r) => keys.map((k) => plain(r[k], formatOf(k))).join('|'))].join(
    '\n',
  );
}

// ── For the screen ───────────────────────────────────────────────────────────

/** Fixed words in a cell (type of write-off, weekday, payment method) are translated too. */
const cell = (lang, key, value) =>
  (key === 'kind' || key === 'name') && typeof value === 'string' ? valueLabel(lang, value) : (value ?? null);

function toUi(blocks, lang, currency) {
  return blocks.map((b) => {
    const title = t(lang, `titles.${b.title}`);
    if (b.type === 'metrics') {
      return { type: b.type, title, items: b.items.map((i) => ({ ...i, label: label(lang, i.key) })) };
    }
    // The screen loads the drafts itself, so an old conversation shows their present state
    if (b.type === 'actions') return { type: b.type, title, ids: b.ids };
    if (b.type === 'alerts') {
      return {
        type: b.type,
        title,
        items: b.items.map((a) => ({
          id: a.id,
          priority: a.priority,
          category: a.category,
          text: t(lang, `signals.${a.kind}`, a.params, currency),
        })),
      };
    }
    if (b.type === 'chart') {
      const { model: _model, ...rest } = b;
      return { ...rest, rows: b.rows.map((r) => ({ ...r, [b.x]: cell(lang, b.x, r[b.x]) })), title, series: b.series.map((key) => ({ key, label: label(lang, key) })) };
    }
    return {
      type: b.type,
      title,
      columns: b.columns.map((c) => ({ ...c, label: label(lang, c.key) })),
      rows: b.rows
        .slice(0, LIMITS.uiRows)
        .map((r) => Object.fromEntries(b.columns.map((c) => [c.key, cell(lang, c.key, r[c.key])]))),
      total: b.total,
    };
  });
}

module.exports = { metrics, table, chart, alerts, toModel, toUi, change, money, num, pct };
