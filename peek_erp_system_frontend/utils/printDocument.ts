import { toast } from 'sonner';
import type { Sale, SaleItem } from '@/types/sales.types';
import type { Quotation } from '@/types/quotation.types';
import type { InstallmentContract, InstallmentReceipt } from '@/types/installment.types';

/** Bills, quotations and receipts, each on an 80 mm roll or on A4. The paper comes from Settings → Printing. */

export type Paper = '80mm' | 'A4';

export interface PrintContext {
  businessName?: string;
  branchName?: string;
  staffName?: string;
  address?: string;
  phone?: string;
  email?: string;
  taxId?: string;
  currency?: string;
  footer?: string;
  billPaper?: Paper;
  quotationPaper?: Paper;
  signature?: { enabled: boolean; name: string; title: string; image: string };
}

interface PrintLine {
  name: string;
  detail?: string;
  quantity?: number;
  price?: number;
  discount?: number;
  total: number;
}

interface PrintDocument {
  title: string;
  fileName: string;
  meta: [string, string][];
  party: [string, string][];
  /** Headings of the line table; without quantity there are only a name and an amount */
  priced: boolean;
  lines: PrintLine[];
  totals: { label: string; value: number; strong?: boolean; minus?: boolean }[];
  badge?: string;
  notes?: string[];
  footer?: string[];
  signature?: boolean;
}

const money = (n: unknown) =>
  Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Names and notes are typed by people: never let them become part of the page code. */
const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const isImage = (src: string) => /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(src);

const date = (value: string) =>
  new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });

const itemName = (item: SaleItem) => item.product?.name ?? item.stock?.product?.name ?? item.stock_uuid;

// ── Layouts ───────────────────────────────────────────────────────────────────

function rows(pairs: [string, string][]) {
  return pairs.map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join('');
}

function signatureBlock(doc: PrintDocument, ctx: PrintContext) {
  if (!doc.signature) return '';
  const s = ctx.signature;
  return `<div class="sign">
    <div class="sign-space">${s && isImage(s.image) ? `<img src="${s.image}" alt=""/>` : ''}</div>
    <div class="sign-line">${esc(s?.name || 'Authorised signature')}</div>
    ${s?.name ? `<div>${esc(s.title || 'Authorised signature')}</div>` : ''}
  </div>`;
}

function totals(doc: PrintDocument, currency: string) {
  return doc.totals
    .map(
      (t) =>
        `<div class="total${t.strong ? ' strong' : ''}"><span>${esc(t.label)}</span><span>${
          t.strong && currency ? `${esc(currency)} ` : ''
        }${t.minus ? '- ' : ''}${money(t.value)}</span></div>`,
    )
    .join('');
}

function rollLayout(doc: PrintDocument, ctx: PrintContext) {
  const contact = [ctx.address, ctx.phone && `Tel: ${ctx.phone}`].filter(Boolean) as string[];
  const lines = doc.lines
    .map(
      (l) => `<tr>
        <td><div class="name">${esc(l.name)}</div>${l.detail ? `<div class="detail">${esc(l.detail)}</div>` : ''}
          ${l.discount ? `<div class="detail">Disc: -${money(l.discount)}/unit</div>` : ''}</td>
        ${doc.priced ? `<td class="mid">${l.quantity}</td><td class="num">${money(l.price)}</td>` : ''}
        <td class="num name">${money(l.total)}</td></tr>`,
    )
    .join('');
  return {
    css: `
      body{font-family:'Courier New',Courier,monospace;font-size:11px;width:72mm;margin:0 auto;padding:3mm 0;color:#000}
      .biz{text-align:center;font-size:16px;font-weight:900;letter-spacing:1px}
      .center{text-align:center;font-size:10px;line-height:1.5}
      .title{text-align:center;font-size:13px;font-weight:700;letter-spacing:2px;border-top:1px solid #000;border-bottom:1px solid #000;padding:4px 0;margin:6px 0}
      .meta{font-size:10px;line-height:1.6}
      .divider{border-top:1px dashed #000;margin:6px 0}
      table{width:100%;border-collapse:collapse;font-size:10px}
      th{border-bottom:1px solid #000;padding:3px 2px;font-size:9px;text-transform:uppercase;text-align:left}
      td{padding:3px 2px;vertical-align:top}
      .name{font-weight:600}.detail{font-size:9px}.mid{text-align:center}.num{text-align:right;white-space:nowrap}
      .total{display:flex;justify-content:space-between;padding:2px 0}
      .total.strong{font-size:13px;font-weight:900;border-top:1px solid #000;padding-top:5px;margin-top:3px}
      .badge{text-align:right;margin-top:4px;font-size:10px;font-weight:700}
      .notes{font-size:9px;line-height:1.5;margin-top:6px;white-space:pre-line}
      .sign{margin:10px auto 0;text-align:center;font-size:10px;width:50mm}
      .sign-space{height:14mm}.sign-space img{max-height:14mm;max-width:50mm}
      .sign-line{border-top:1px solid #000;padding-top:3px;font-weight:700}
      .branding{margin-top:8px;text-align:center;font-size:8px;letter-spacing:1px}`,
    body: `
      ${ctx.businessName ? `<div class="biz">${esc(ctx.businessName)}</div>` : ''}
      <div class="center">${[ctx.branchName, ...contact].filter(Boolean).map(esc).join('<br/>')}</div>
      <div class="title">${esc(doc.title)}</div>
      <div class="meta">${rows([...doc.meta, ...doc.party])}</div>
      <div class="divider"></div>
      <table><thead><tr><th>Item</th>${doc.priced ? '<th class="mid">Qty</th><th class="num">Price</th>' : ''}<th class="num">Total</th></tr></thead><tbody>${lines}</tbody></table>
      <div class="divider"></div>
      ${totals(doc, ctx.currency ?? '')}
      ${doc.badge ? `<div class="badge">${esc(doc.badge)}</div>` : ''}
      ${doc.notes?.length ? `<div class="notes">${doc.notes.map(esc).join('\n')}</div>` : ''}
      ${signatureBlock(doc, ctx)}
      ${doc.footer?.length ? `<div class="divider"></div><div class="center">${doc.footer.map(esc).join('<br/>')}</div>` : ''}
      <div class="branding">powered by peek_erp</div>`,
  };
}

function a4Layout(doc: PrintDocument, ctx: PrintContext) {
  const contact = [
    ctx.address,
    [ctx.phone && `Tel: ${ctx.phone}`, ctx.email].filter(Boolean).join('  ·  '),
    ctx.taxId && `Tax No: ${ctx.taxId}`,
  ].filter(Boolean) as string[];
  const withDiscount = doc.priced && doc.lines.some((l) => l.discount);
  const lines = doc.lines
    .map(
      (l, i) => `<tr>
        <td class="no">${i + 1}</td>
        <td><div class="name">${esc(l.name)}</div>${l.detail ? `<div class="detail">${esc(l.detail)}</div>` : ''}</td>
        ${doc.priced ? `<td class="num">${l.quantity}</td><td class="num">${money(l.price)}</td>` : ''}
        ${withDiscount ? `<td class="num">${l.discount ? money(l.discount) : '–'}</td>` : ''}
        <td class="num name">${money(l.total)}</td></tr>`,
    )
    .join('');
  return {
    css: `
      body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#1a1f36;width:180mm;margin:0 auto;line-height:1.5}
      .head{display:flex;justify-content:space-between;gap:12mm;border-bottom:2px solid #1a1f36;padding-bottom:5mm;margin-bottom:6mm}
      .biz{font-size:22px;font-weight:700;line-height:1.2}.soft{color:#4b5268}
      .title{font-size:20px;font-weight:700;letter-spacing:2px;text-align:right;white-space:nowrap}
      .head .meta{text-align:right}
      .party{margin-bottom:6mm}
      table{width:100%;border-collapse:collapse}
      thead{display:table-header-group}tr{break-inside:avoid}
      th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.5px;background:#eef0f5;padding:2.2mm 2.5mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      td{padding:2.2mm 2.5mm;border-bottom:1px solid #dcdfe8;vertical-align:top}
      .no{width:10mm;color:#4b5268}.num{text-align:right;white-space:nowrap}.name{font-weight:600}.detail{font-size:10px;color:#4b5268}
      .bottom{display:flex;justify-content:space-between;gap:12mm;margin-top:6mm;break-inside:avoid}
      .notes{flex:1;white-space:pre-line;color:#4b5268}
      .sums{width:75mm}.total{display:flex;justify-content:space-between;padding:1mm 0}
      .total.strong{font-size:16px;font-weight:700;border-top:2px solid #1a1f36;margin-top:1.5mm;padding-top:2.5mm}
      .badge{text-align:right;color:#4b5268;margin-top:1.5mm}
      .sign{width:65mm;margin:12mm 0 0 auto;text-align:center;break-inside:avoid}
      .sign-space{height:20mm;display:flex;align-items:flex-end;justify-content:center}.sign-space img{max-height:20mm;max-width:60mm}
      .sign-line{border-top:1px solid #1a1f36;padding-top:1.5mm;font-weight:700}
      .center{text-align:center;margin-top:12mm;color:#4b5268}
      .branding{text-align:center;font-size:9px;color:#7a8095;margin-top:3mm}`,
    body: `
      <div class="head">
        <div>${ctx.businessName ? `<div class="biz">${esc(ctx.businessName)}</div>` : ''}
          <div class="soft">${[ctx.branchName, ...contact].filter(Boolean).map(esc).join('<br/>')}</div></div>
        <div><div class="title">${esc(doc.title)}</div><div class="meta">${rows(doc.meta)}</div></div>
      </div>
      <div class="party">${rows(doc.party)}</div>
      <table><thead><tr><th>#</th><th>Item</th>${doc.priced ? '<th class="num">Qty</th><th class="num">Unit price</th>' : ''}${withDiscount ? '<th class="num">Discount</th>' : ''}<th class="num">Amount</th></tr></thead><tbody>${lines}</tbody></table>
      <div class="bottom"><div class="notes">${(doc.notes ?? []).map(esc).join('\n')}</div>
        <div class="sums">${totals(doc, ctx.currency ?? '')}${doc.badge ? `<div class="badge">${esc(doc.badge)}</div>` : ''}</div></div>
      ${signatureBlock(doc, ctx)}
      ${doc.footer?.length ? `<div class="center">${doc.footer.map(esc).join('<br/>')}</div>` : ''}
      <div class="branding">powered by peek_erp</div>`,
  };
}

export function documentHtml(doc: PrintDocument, ctx: PrintContext, paper: Paper) {
  const { css, body } = paper === 'A4' ? a4Layout(doc, ctx) : rollLayout(doc, ctx);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(doc.fileName)}</title>
    <style>*{box-sizing:border-box;margin:0;padding:0}${css}
    ${paper === 'A4' ? '@page{size:A4;margin:15mm}@media screen{body{padding:15mm 0}}' : ''}</style>
    </head><body>${body}</body></html>`;
}

function print(doc: PrintDocument, ctx: PrintContext, paper: Paper) {
  const win = window.open('', '_blank', paper === 'A4' ? 'width=900,height=1000' : 'width=400,height=650');
  if (!win) {
    toast.error('Please allow pop-ups for printing');
    return;
  }
  win.document.write(documentHtml(doc, ctx, paper));
  win.document.close();
  win.focus();
  setTimeout(() => {
    if (paper === '80mm') {
      // One page as long as the bill, so the roll is cut right after it
      const height = Math.ceil((win.document.body.scrollHeight * 25.4) / 96) + 4;
      const page = win.document.createElement('style');
      page.textContent = `@page{size:80mm ${Math.max(height, 81)}mm;margin:0}`;
      win.document.head.appendChild(page);
    }
    win.print();
    win.close();
  }, 300);
}

// ── Documents ─────────────────────────────────────────────────────────────────

export function saleDocument(sale: Sale, ctx: PrintContext): PrintDocument {
  const lines: PrintLine[] = [
    ...(sale.items ?? []).map((i) => ({ ...i, name: itemName(i), detail: undefined })),
    ...(sale.nonStockItems ?? []).map((i) => ({
      ...i,
      name: i.unit ? `${i.name} (${i.unit})` : i.name,
      detail: 'Non-stock item',
    })),
  ].map((i) => {
    const price = Number(i.selling_price);
    const discount = Number(i.discount_per_unit ?? 0);
    const quantity = Number(i.quantity);
    return { name: i.name, detail: i.detail, quantity, price, discount, total: (price - discount) * quantity };
  });
  const gross = lines.reduce((s, l) => s + l.price! * l.quantity!, 0);
  const total = lines.reduce((s, l) => s + l.total, 0);

  return {
    title: 'TAX INVOICE',
    fileName: `Invoice ${sale.sales_no}`,
    meta: [
      ['Invoice #', sale.sales_no],
      ['Date', new Date(sale.sold_at).toLocaleString()],
      ...(ctx.staffName ? ([['Served by', ctx.staffName]] as [string, string][]) : []),
    ],
    party: [
      ['Customer', sale.customer?.name ?? 'Walk-in Customer'],
      ...(sale.customer?.phone ? ([['Phone', sale.customer.phone]] as [string, string][]) : []),
    ],
    priced: true,
    lines,
    totals: [
      { label: 'Subtotal', value: gross },
      ...(gross - total > 0.004 ? [{ label: 'Discount', value: gross - total, minus: true }] : []),
      { label: 'TOTAL', value: total, strong: true },
    ],
    badge: sale.payment_method ? `Paid by ${sale.payment_method.toUpperCase()}` : undefined,
    footer: [ctx.footer || 'Thank you for your purchase!', 'Please keep this receipt for your records.'],
  };
}

export function printSaleInvoice(sale: Sale, ctx: PrintContext = {}) {
  print(saleDocument(sale, ctx), ctx, ctx.billPaper ?? '80mm');
}

export function quotationDocument(q: Quotation): PrintDocument {
  const discount = Number(q.total_discount);
  return {
    title: 'QUOTATION',
    fileName: `Quotation ${q.quotation_no}`,
    meta: [
      ['Quotation #', q.quotation_no],
      ['Date', date(q.createdAt)],
      ['Valid until', date(q.valid_until)],
    ],
    party: [
      ['Customer', q.customer?.name ?? q.customer_name ?? 'Customer'],
      ...(q.customer?.phone ? ([['Phone', q.customer.phone]] as [string, string][]) : []),
      ...(q.customer?.email ? ([['Email', q.customer.email]] as [string, string][]) : []),
    ],
    priced: true,
    lines: (q.items ?? []).map((i) => ({
      name: i.name,
      detail: [i.sku, i.unit].filter(Boolean).join(' · ') || undefined,
      quantity: Number(i.quantity),
      price: Number(i.selling_price),
      discount: Number(i.discount_per_unit),
      total: (Number(i.selling_price) - Number(i.discount_per_unit)) * Number(i.quantity),
    })),
    totals: [
      { label: 'Subtotal', value: Number(q.gross_amount) },
      ...(discount > 0 ? [{ label: 'Discount', value: discount, minus: true }] : []),
      { label: 'TOTAL', value: Number(q.total_amount), strong: true },
    ],
    notes: q.notes ? [q.notes] : [],
    signature: q.with_signature,
  };
}

export function printQuotation(q: Quotation, ctx: PrintContext = {}) {
  print(quotationDocument(q), ctx, ctx.quotationPaper ?? 'A4');
}

export function installmentReceiptDocument(
  contract: InstallmentContract,
  r: InstallmentReceipt,
): PrintDocument {
  const lines = r.lines.map((l) => ({
    name: `Instalment ${l.number} of ${contract.period_months}`,
    detail: [
      `due ${date(l.due_date)}`,
      l.interest + l.tax > 0 && `arrears interest ${money(l.interest)}, special tax ${money(l.tax)}`,
      l.still_open > 0 && `${money(l.still_open)} still open`,
    ].filter(Boolean).join(' · '),
    total: l.principal + l.interest + l.tax,
  }));
  return {
    title: 'PAYMENT RECEIPT',
    fileName: `Receipt ${r.receipt_code}`,
    meta: [
      ['Receipt #', r.receipt_code],
      ['Date', new Date(r.received_at).toLocaleString()],
      ['Contract', contract.contract_code],
    ],
    party: [
      ['Customer', contract.customer?.name ?? 'Walk-in Customer'],
      ['Product', contract.product?.name ?? '–'],
    ],
    priced: false,
    lines,
    totals: [
      { label: 'PAID', value: Number(r.amount), strong: true },
      { label: 'Still to pay after this', value: Number(r.balance_after) },
    ],
    badge: `Paid by ${r.payment_method.toUpperCase()}`,
    footer: ['Thank you. Please keep this receipt for your records.'],
  };
}

export function printInstallmentReceipt(
  contract: InstallmentContract,
  receipt: InstallmentReceipt,
  ctx: PrintContext = {},
) {
  print(installmentReceiptDocument(contract, receipt), ctx, ctx.billPaper ?? '80mm');
}
