import type { BlockFormat, CellValue, Source, TableBlock } from '@/types/ai.types';

const number = (v: number, digits: number) => v.toLocaleString('en-US', { maximumFractionDigits: digits });

export function formatDay(iso: string, withYear = true) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' }),
  });
}

export function formatValue(value: CellValue | undefined, format: BlockFormat, currency: string): string {
  if (value === null || value === undefined || value === '') return '–';
  if (format === 'date') return formatDay(String(value));
  if (typeof value !== 'number') return String(value);
  if (format === 'money') return `${currency} ${number(value, 0)}`;
  if (format === 'pct') return `${number(value, 1)}%`;
  return number(value, Math.abs(value) >= 100 ? 0 : 1);
}

export const compact = (v: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);

/** "1 Dec – 15 Dec 2026 · all 3 branches" */
export function describeSource(s: Source): string {
  const dates = !s.from || !s.to
    ? `As of ${formatDay(s.as_of)}`
    : s.from === s.to
      ? formatDay(s.from)
      : `${formatDay(s.from, s.from.slice(0, 4) !== s.to.slice(0, 4))} – ${formatDay(s.to)}`;
  const where = s.branch ?? (s.branches === 1 ? 'your branch' : `all ${s.branches} branches`);
  return `${dates} · ${where}`;
}

export function toCsv(block: TableBlock): string {
  const cell = (v: CellValue | undefined) => {
    let text = v === null || v === undefined ? '' : String(v);
    // A name starting with = + - @ would run as a formula in Excel
    if (typeof v === 'string' && /^[=+\-@\t]/.test(text)) text = `'${text}`;
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [
    block.columns.map((c) => cell(c.label)).join(','),
    ...block.rows.map((r) => block.columns.map((c) => cell(r[c.key])).join(',')),
  ].join('\n');
}

export function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob(['﻿', content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
