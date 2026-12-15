'use strict';

/**
 * Turn the result of an analytics service into a few short lines for the model. Ids and
 * ready-made sentences are dropped, long day-by-day lists are added up into about ten parts.
 */

const MAX_ROWS = 10;
const SKIP = /(^|_)(id|uuid|sku|phone|email|color)$|^insights$|^support_pct$/;

/** Field names a reader without the code understands. Wrong readings of a bare "share_pct" end up in the text. */
const NAMES = {
  share_pct: 'of_100_bills_with_product_1_how_many_also_have_product_2',
  lift: 'times_more_often_than_chance',
  frequency: 'bills_with_both',
  margin_1_pct: 'profit_on_product_1_in_percent_of_its_price',
  margin_2_pct: 'profit_on_product_2_in_percent_of_its_price',
  margin_pct: 'profit_left_of_every_100_sold',
  gross_margin_pct: 'profit_left_of_every_100_sold',
  markup_pct: 'added_to_every_100_of_cost',
  avg_order_value: 'average_bill',
  avg_basket_value: 'average_bill',
  avg_transaction_value: 'average_bill',
  avg_basket: 'average_bill',
  pct: 'of_100_bills',
  cogs: 'cost_of_the_goods_sold',
  locked_value: 'money_tied_up',
  at_risk_value: 'cost_of_stock_that_expires',
  turnover_rate: 'times_the_stock_was_sold',
};
/** Spaces, because the model copies names with underscores into its sentences. */
const nameOf = (key) => (NAMES[key] || key).replace(/_/g, ' ');

const round = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100);
const isNumber = (v) => typeof v === 'number' || (typeof v === 'string' && v !== '' && /^-?\d+(\.\d+)?$/.test(v));
const cell = (v) => {
  if (v === null || v === undefined || v === '') return '-';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (isNumber(v)) return round(Number(v)).toLocaleString('en-US'); // ready to copy: 1,596,077
  return String(v).replace(/[|\n\r]+/g, ' ').slice(0, 60);
};

const toDay = (text) => Date.parse(text.length === 7 ? `${text}-01` : text) / 86_400_000;

/** Days, weeks and months that are not complete look like a fall, so they are left out at both ends. */
function completeOnly(rows, dateOf, { today, from }) {
  const days = rows.map((r) => toDay(dateOf(r)));
  if (rows.length < 2 || days.some(Number.isNaN)) return rows;
  const step = Math.min(...days.slice(1).map((d, i) => d - days[i]));
  const length = step >= 28 ? 31 : step >= 6 ? 7 : 1;
  // Month by month lists (YYYY-MM) always cover one year back, whatever period is chosen
  const start = dateOf(rows[0]).length === 7 ? toDay(today) - 365 : toDay(from);
  const end = toDay(today);
  return rows.filter((_, i) => days[i] + length <= end && (length === 1 || days[i] >= start));
}

/**
 * A long series → averages of 7 (or 30) rows, so that full weeks are compared with full weeks,
 * and the change from the first to the last line worked out here rather than by the model.
 */
function seriesToText(name, all, x, { today, from }) {
  const rows = completeOnly(all, (r) => cell(r[x]), { today, from });
  if (!rows.length) return `${nameOf(name)}: none`;
  const keys = Object.keys(rows[0]).filter((k) => k !== x && !SKIP.test(k) && isNumber(rows[0][k]));
  const size = rows.length <= 14 ? 1 : rows.length <= 100 ? 7 : 30;
  const lines = [];
  // Count from the end, so that the last line is a full one; a short first one is left out
  for (let end = rows.length; end >= size; end -= size) {
    const part = rows.slice(end - size, end);
    const line = { when: size === 1 ? cell(part[0][x]) : `${cell(part[0][x])} to ${cell(part.at(-1)[x])}` };
    for (const key of keys) line[key] = part.reduce((sum, r) => sum + Number(r[key] || 0), 0) / size;
    lines.unshift(line);
  }
  const [first, last] = [lines[0], lines.at(-1)];
  const changes = lines.length < 2 ? [] : keys.filter((k) => first[k] > 0)
    .map((k) => `${nameOf(k)} ${last[k] >= first[k] ? '+' : ''}${round(((last[k] - first[k]) / first[k]) * 100)}%`);
  return [
    `${nameOf(name)}${size > 1 ? ` (each line is the AVERAGE of ${size} entries, not a total)` : ''}: when | ${keys.map(nameOf).join(' | ')}`,
    ...lines.map((l) => [l.when, ...keys.map((k) => cell(l[k]))].join(' | ')),
    ...(changes.length ? [`change from ${first.when} until ${last.when}: ${changes.join(', ')}`] : []),
  ].join('\n');
}

function rowsToText(name, rows, period) {
  if (!rows.length) return `${nameOf(name)}: none`;
  if (typeof rows[0] === 'string') return `${nameOf(name)}:\n${rows.map((r) => `- ${r}`).join('\n')}`;
  const x = ['date', 'week', 'month', 'period'].find((k) => k in rows[0]);
  if (x) return seriesToText(name, rows, x, period);
  const shown = rows.slice(0, name === 'by_hour' ? 24 : MAX_ROWS);
  const keys = Object.keys(shown[0]).filter((k) => !SKIP.test(k) && typeof shown[0][k] !== 'object');
  const more = rows.length > shown.length ? ` (first ${shown.length} of ${rows.length})` : '';
  return [`${nameOf(name)}${more}: ${keys.map(nameOf).join(' | ')}`, ...shown.map((r) => keys.map((k) => cell(r[k])).join(' | '))].join('\n');
}

/** @param {{ today: string, from: string }} period  YYYY-MM-DD */
function compact(data, period) {
  return Object.entries(data)
    .filter(([key, value]) => !SKIP.test(key) && value !== null && value !== undefined)
    .map(([key, value]) => {
      if (Array.isArray(value)) return rowsToText(key, value, period);
      if (typeof value === 'object') {
        return `${nameOf(key)}: ${Object.entries(value).filter(([k, v]) => !SKIP.test(k) && typeof v !== 'object').map(([k, v]) => `${nameOf(k)} ${cell(v)}`).join('; ')}`;
      }
      return `${nameOf(key)}: ${cell(value)}`;
    })
    .join('\n');
}

module.exports = { compact };
