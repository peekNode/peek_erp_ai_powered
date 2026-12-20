const ExcelJS = require('exceljs');
const puppeteer = require('puppeteer');

function safeFilePart(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function toCsvValue(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return `"${String(s).replace(/"/g, '""')}"`;
}

function buildCsv(columns, rows) {
  const header = columns.map((c) => toCsvValue(c.label || c.key)).join(',');
  const lines = rows.map((r) => columns.map((c) => toCsvValue(r[c.key])).join(','));
  return [header, ...lines].join('\n');
}

async function buildXlsx(title, columns, rows, summary) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PeekERP';
  wb.created = new Date();

  const ws = wb.addWorksheet('Report');
  ws.columns = columns.map((c) => ({
    header: c.label || c.key,
    key: c.key,
    width: Math.min(40, Math.max(12, String(c.label || c.key).length + 2)),
  }));

  rows.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  if (summary && Object.keys(summary).length) {
    const s = wb.addWorksheet('Summary');
    s.addRow(['Metric', 'Value']);
    s.getRow(1).font = { bold: true };
    for (const [k, v] of Object.entries(summary)) {
      s.addRow([k, v]);
    }
    s.columns = [{ width: 28 }, { width: 30 }];
  }

  return wb.xlsx.writeBuffer();
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildHtml(title, columns, rows, summary, filters) {
  const summaryRows = summary
    ? Object.entries(summary)
        .map(([k, v]) => `<tr><td class="k">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
        .join('')
    : '';

  const filterRows = filters
    ? Object.entries(filters)
        .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
        .map(([k, v]) => `<span class="chip"><b>${escapeHtml(k)}</b>: ${escapeHtml(v)}</span>`)
        .join(' ')
    : '';

  const th = columns.map((c) => `<th>${escapeHtml(c.label || c.key)}</th>`).join('');
  const tr = rows
    .map((r) => {
      const tds = columns
        .map(
          (c) =>
            `<td>${escapeHtml(r[c.key] === null || r[c.key] === undefined ? '' : r[c.key])}</td>`,
        )
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');

  return `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial; color: #0f172a; margin: 24px; }
        h1 { font-size: 18px; margin: 0 0 8px; }
        .meta { font-size: 12px; color: #475569; margin-bottom: 12px; }
        .chip { display: inline-block; font-size: 11px; background: #f1f5f9; border: 1px solid #e2e8f0; padding: 4px 8px; border-radius: 999px; margin: 0 6px 6px 0; }
        .grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; padding: 8px; text-align: left; }
        td { border: 1px solid #e2e8f0; padding: 8px; font-size: 12px; }
        .summary { width: 420px; max-width: 100%; }
        .summary td.k { font-weight: 600; width: 52%; }
        @page { margin: 18mm; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">Generated at: ${escapeHtml(new Date().toISOString())}</div>
      ${filterRows ? `<div class="meta">${filterRows}</div>` : ''}
      <div class="grid">
        ${summaryRows ? `<table class="summary">${summaryRows}</table>` : ''}
        <table>
          <thead><tr>${th}</tr></thead>
          <tbody>${tr || `<tr><td colspan="${columns.length}">No data</td></tr>`}</tbody>
        </table>
      </div>
    </body>
  </html>`;
}

async function buildPdf(title, columns, rows, summary, filters) {
  const html = buildHtml(title, columns, rows, summary, filters);

  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    // The page is self-contained: no scripts and no network, so text from the data can never
    // fetch anything (for example from the server's internal network)
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on('request', (req) => (req.url().startsWith('data:') ? req.continue() : req.abort()));
    await page.setContent(html, { waitUntil: 'load' });
    return await page.pdf({
      format: 'A4',
      printBackground: true,
    });
  } finally {
    await browser.close();
  }
}

module.exports = {
  safeFilePart,
  buildCsv,
  buildXlsx,
  buildPdf,
};
