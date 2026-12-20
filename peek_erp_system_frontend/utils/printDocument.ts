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

const dateTime = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
  });

const PAYMENT_NAMES: Record<string, string> = {
  cash: 'Cash', bank: 'Bank transfer', cheque: 'Cheque', credit: 'Credit',
};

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
  const contact = [
    ctx.address,
    ctx.phone && `Tel: ${ctx.phone}`,
    ctx.taxId && `Tax No: ${ctx.taxId}`,
  ].filter(Boolean) as string[];
  // Two lines per item: the name across the paper, then quantity × price and the amount
  const lines = doc.lines
    .map((l) => {
      const detail = [l.detail, l.discount ? `discount ${money(l.discount)} each` : '']
        .filter(Boolean)
        .map((d) => `<div class="detail">${esc(d)}</div>`)
        .join('');
      return doc.priced
        ? `<div class="item"><div class="name">${esc(l.name)}</div>${detail}
            <div class="row"><span>${esc(l.quantity)} x ${money(l.price)}</span><b>${money(l.total)}</b></div></div>`
        : `<div class="item"><div class="row"><span class="name">${esc(l.name)}</span><b>${money(l.total)}</b></div>${detail}</div>`;
    })
    .join('');
  const count = doc.lines.length;
  return {
    css: `
      html,body{background:#fff}
      body{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.35;font-weight:500;width:72mm;margin:0 auto;padding:2mm 1mm 3mm;color:#000;-webkit-font-smoothing:none}
      b,.name{font-weight:700}
      .biz{text-align:center;font-size:17px;font-weight:800;line-height:1.2}
      .center{text-align:center;font-size:11px}
      .title{text-align:center;font-size:13px;font-weight:800;letter-spacing:1px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;padding:3px 0;margin:5px 0}
      .row{display:flex;justify-content:space-between;gap:6px}
      .row span:last-child,.row b:last-child{text-align:right;white-space:nowrap}
      .meta .row{font-size:11.5px}
      .divider{border-top:1.5px dashed #000;margin:5px 0}
      .head{font-size:10.5px;font-weight:800;text-transform:uppercase}
      .item{padding:3px 0;border-bottom:1px dotted #000}
      .item:last-child{border-bottom:0}
      .detail{font-size:11px}
      .total{display:flex;justify-content:space-between;padding:1px 0;font-size:12.5px}
      .total.strong{font-size:16px;font-weight:800;border-top:1.5px solid #000;border-bottom:1.5px solid #000;padding:4px 0;margin:3px 0}
      .badge{display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-top:2px}
      .notes{font-size:11px;margin-top:5px;white-space:pre-line}
      .sign{margin:8px auto 0;text-align:center;font-size:11px;width:50mm}
      .sign-space{height:14mm}.sign-space img{max-height:14mm;max-width:50mm}
      .sign-line{border-top:1px solid #000;padding-top:3px;font-weight:700}
      .thanks{text-align:center;font-size:12px;font-weight:700;margin-top:2px}
      .branding{margin-top:5px;text-align:center;font-size:9px}`,
    body: `
      ${ctx.businessName ? `<div class="biz">${esc(ctx.businessName)}</div>` : ''}
      <div class="center">${[ctx.branchName, ...contact].filter(Boolean).map(esc).join('<br/>')}</div>
      <div class="title">${esc(doc.title)}</div>
      <div class="meta">${[...doc.meta, ...doc.party]
        .map(([k, v]) => `<div class="row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`)
        .join('')}</div>
      <div class="divider"></div>
      <div class="row head"><span>${doc.priced ? 'Item / Qty x Price' : 'Description'}</span><span>Amount</span></div>
      <div class="divider" style="margin-top:2px"></div>
      <div class="items">${lines}</div>
      <div class="divider"></div>
      ${totals(doc, ctx.currency ?? '')}
      ${doc.priced ? `<div class="total"><span>No. of items</span><span>${count}</span></div>` : ''}
      ${doc.badge ? `<div class="badge"><span>Payment</span><span>${esc(doc.badge)}</span></div>` : ''}
      ${doc.notes?.length ? `<div class="notes">${doc.notes.map(esc).join('\n')}</div>` : ''}
      ${signatureBlock(doc, ctx)}
      ${doc.footer?.length ? `<div class="divider"></div>${doc.footer.map((f, i) => `<div class="${i === 0 ? 'thanks' : 'center'}">${esc(f)}</div>`).join('')}` : ''}
      <div class="branding">Powered by Peek ERP</div>`,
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
    ${paper === 'A4' ? '@page{size:A4;margin:15mm}@media screen{body{padding:15mm 0}}' : '@page{size:80mm 200mm;margin:0}'}</style>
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

  const ready = async () => {
    // measure only once fonts and pictures are in, or the length comes out wrong
    try {
      await win.document.fonts?.ready;
    } catch { /* older browsers */ }
    await Promise.all(
      Array.from(win.document.images).map((img) =>
        img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }),
      ),
    );
    if (paper === '80mm') {
      // one page exactly as long as the bill: no blank paper after it, and the cutter cuts right there
      const px = Math.ceil(win.document.body.getBoundingClientRect().height);
      const mm = Math.ceil((px * 25.4) / 96) + 2;
      const page = win.document.createElement('style');
      page.textContent = `@page{size:80mm ${mm}mm;margin:0}html,body{height:auto;overflow:hidden}`;
      win.document.head.appendChild(page);
    }
    win.print();
    win.close();
  };
  setTimeout(() => { void ready(); }, 150);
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

  const paidNow = Number(sale.paid_now ?? 0);
  const onCredit = sale.payment_method === 'credit';
  return {
    // "Tax invoice" only for a business registered for tax
    title: ctx.taxId ? 'TAX INVOICE' : 'INVOICE',
    fileName: `Invoice ${sale.sales_no}`,
    meta: [
      ['Bill No', sale.sales_no],
      ['Date', dateTime(sale.sold_at)],
      ...(ctx.staffName ? ([['Cashier', ctx.staffName]] as [string, string][]) : []),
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
      ...(onCredit
        ? [
            { label: 'Paid now', value: paidNow },
            { label: 'Balance due (credit)', value: Math.max(0, total - paidNow) },
          ]
        : []),
    ],
    badge: sale.payment_method ? PAYMENT_NAMES[sale.payment_method] ?? sale.payment_method : undefined,
    footer: [
      ctx.footer || 'Thank you for shopping with us!',
      'Please keep this bill for returns and warranty.',
    ],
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
      ['Date', dateTime(r.received_at)],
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
    badge: PAYMENT_NAMES[r.payment_method] ?? r.payment_method,
    footer: ['Thank you for your payment.', 'Please keep this receipt for your records.'],
  };
}

export function printInstallmentReceipt(
  contract: InstallmentContract,
  receipt: InstallmentReceipt,
  ctx: PrintContext = {},
) {
  print(installmentReceiptDocument(contract, receipt), ctx, ctx.billPaper ?? '80mm');
}
