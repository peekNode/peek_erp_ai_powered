import { toast } from 'sonner';
import { barcodeSvg } from '@/utils/barcode';

/**
 * Barcode stickers and price tags for a label printer (e.g. a 4-inch Zebra), on rolls of
 * stickers one or two across. Each printed page is one row of stickers.
 */

export const LABEL_SIZES = {
  '50x25': { w: 50, h: 25, label: '50 × 25 mm' },
  '38x25': { w: 38, h: 25, label: '38 × 25 mm' },
  '40x20': { w: 40, h: 20, label: '40 × 20 mm' },
  '40x25': { w: 40, h: 25, label: '40 × 25 mm' },
} as const;
export type LabelSize = keyof typeof LABEL_SIZES;

export interface LabelItem {
  name: string;
  barcode?: string | null;
  price: number;
  /** yyyy-mm-dd */
  mfd?: string | null;
  exp?: string | null;
  copies: number;
}

export interface LabelOptions {
  /** barcode sticker, or a price tag without a barcode */
  kind: 'barcode' | 'tag';
  size: LabelSize;
  across: 1 | 2;
  /** space between the two stickers of a row, in mm */
  gap: number;
  shopName?: string;
  regNo?: string;
  currency: string;
  showShop: boolean;
  /** barcode stickers: also print the expiry date */
  showExpOnBarcode: boolean;
}

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const money = (n: number) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const shortDate = (d?: string | null) => {
  if (!d) return '';
  const [y, m, day] = d.slice(0, 10).split('-');
  return y && m && day ? `${day}/${m}/${y}` : '';
};

function barcodeLabel(item: LabelItem, o: LabelOptions) {
  const code = (item.barcode ?? '').trim();
  const exp = o.showExpOnBarcode && item.exp ? `<span>EXP ${shortDate(item.exp)}</span>` : '';
  return `
    ${o.showShop && o.shopName ? `<div class="shop">${esc(o.shopName)}</div>` : ''}
    <div class="name one">${esc(item.name)}</div>
    ${code ? `<div class="bars">${barcodeSvg(code)}</div><div class="digits">${esc(code)}</div>` : '<div class="nobar">no barcode</div>'}
    <div class="price-row">${exp}<b>${esc(o.currency)} ${money(item.price)}</b></div>`;
}

function priceTag(item: LabelItem, o: LabelOptions) {
  const dates = [item.mfd && `MFD ${shortDate(item.mfd)}`, item.exp && `EXP ${shortDate(item.exp)}`].filter(Boolean);
  return `
    ${o.showShop && o.shopName ? `<div class="shop">${esc(o.shopName)}</div>` : ''}
    ${o.regNo ? `<div class="reg">Reg. No: ${esc(o.regNo)}</div>` : ''}
    <div class="name two">${esc(item.name)}</div>
    <div class="big">${esc(o.currency)} ${money(item.price)}</div>
    ${dates.length ? `<div class="dates">${dates.map(esc).join('&nbsp;&nbsp;')}</div>` : ''}`;
}

export function labelsHtml(items: LabelItem[], o: LabelOptions) {
  const { w, h } = LABEL_SIZES[o.size];
  const pageW = w * o.across + o.gap * (o.across - 1);
  const small = w < 40 || h < 25; // 38 mm wide or 20 mm high: a step smaller

  const all = items.flatMap((i) => Array.from({ length: Math.max(0, Math.floor(i.copies)) }, () => i));
  const rows: LabelItem[][] = [];
  for (let i = 0; i < all.length; i += o.across) rows.push(all.slice(i, i + o.across));

  const label = (item?: LabelItem) =>
    `<div class="label">${item ? (o.kind === 'barcode' ? barcodeLabel(item, o) : priceTag(item, o)) : ''}</div>`;

  const css = `
    *{box-sizing:border-box;margin:0;padding:0}
    @page{size:${pageW}mm ${h}mm;margin:0}
    html,body{background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}
    .row{width:${pageW}mm;height:${h}mm;display:flex;gap:${o.gap}mm;break-after:page;page-break-after:always;overflow:hidden}
    .row:last-child{break-after:auto;page-break-after:auto}
    .label{width:${w}mm;height:${h}mm;padding:1.2mm 1.5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;text-align:center}
    .shop{font-size:${small ? 5.5 : 6}pt;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.1}
    .reg{font-size:${small ? 5.5 : 6}pt;line-height:1.1}
    .name{font-weight:700;font-size:${small ? 6.5 : 7.5}pt;line-height:1.15;overflow:hidden}
    .name.one{white-space:nowrap;text-overflow:ellipsis}
    .name.two{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
    .bars{height:${h < 25 ? 7 : 9.5}mm;width:100%;flex-shrink:0}
    .bars svg{display:block;fill:#000}
    .digits{font-size:${small ? 6 : 6.5}pt;letter-spacing:.5px;line-height:1}
    .nobar{font-size:6pt;font-style:italic}
    .price-row{display:flex;justify-content:${o.showExpOnBarcode ? 'space-between' : 'center'};align-items:baseline;font-size:${small ? 5.5 : 6}pt;line-height:1}
    .price-row b{font-size:${small ? 8.5 : 9.5}pt;font-weight:800}
    .big{font-size:${small ? 12 : 14}pt;font-weight:800;line-height:1.05}
    .dates{font-size:${small ? 5.5 : 6.5}pt;font-weight:700;white-space:nowrap}
    @media screen{body{padding:6mm;background:#eee}.row{background:#fff;margin-bottom:3mm;outline:1px dashed #999}.label{outline:1px solid #ccc}}`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Labels</title><style>${css}</style></head>
    <body>${rows.map((r) => `<div class="row">${label(r[0])}${o.across === 2 ? label(r[1]) : ''}</div>`).join('')}</body></html>`;
}

export function printLabels(items: LabelItem[], o: LabelOptions) {
  const count = items.reduce((n, i) => n + Math.max(0, Math.floor(i.copies)), 0);
  if (!count) {
    toast.error('Add at least one label to print');
    return;
  }
  const win = window.open('', '_blank', 'width=700,height=700');
  if (!win) {
    toast.error('Please allow pop-ups for printing');
    return;
  }
  win.document.write(labelsHtml(items, o));
  win.document.close();
  win.focus();
  setTimeout(async () => {
    try {
      await win.document.fonts?.ready;
    } catch { /* older browsers */ }
    win.print();
    win.close();
  }, 200);
}
