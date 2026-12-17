const ApiError = require('../../../utils/ApiError');
const { REPORTS, BASIC_REPORTS } = require('./reports.registry');
const ReportsSql = require('./reports.sql');
const { safeFilePart, buildCsv, buildXlsx, buildPdf } = require('./reports.export');

function nowDatePart() {
  return new Date().toISOString().split('T')[0];
}

function parseIntSafe(v, d) {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) ? n : d;
}

function pick(obj, keys) {
  const out = {};
  for (const k of keys) out[k] = obj?.[k];
  return out;
}

function normalizePerm(p) {
  return String(p || '')
    .trim()
    .toUpperCase();
}

function hasPerm(actor, perm) {
  const set = new Set((actor.permissions || []).map(normalizePerm));
  const a = normalizePerm(perm);
  const b = a.startsWith('BACKEND:') ? a.replace(/^BACKEND:/, '') : `BACKEND:${a}`;
  return set.has(a) || set.has(b);
}

const inPlan = (actor, report) => actor.plan?.reports !== 'basic' || BASIC_REPORTS.includes(report.key);

function enforceReportAccess(actor, report, mode) {
  if (!inPlan(actor, report)) {
    throw new ApiError(
      403,
      'PLAN_UPGRADE_REQUIRED',
      `This report is not included in the ${actor.plan.name || 'current'} plan. Choose a larger plan to use it.`,
    );
  }
  if (actor.isSystem || actor.isSuperAdmin) return;
  const required = mode === 'export' ? report.permissions.export : report.permissions.read;
  if (!required) return;
  if (!hasPerm(actor, required)) {
    throw ApiError.forbidden('Insufficient permissions', 'PERMISSION_DENIED');
  }
}

function applyBranchScope(actor, filters) {
  // If a branch manager (or any request with a fixed branch context), force branch_id.
  if (actor.isBranchManager && actor.branchId) {
    return { ...filters, branch_id: actor.branchId };
  }
  return filters;
}

class ReportsService {
  static getCatalog(actor) {
    // Return only reports the user can read (RBAC filtered).
    return REPORTS.filter((r) => {
      try {
        enforceReportAccess(actor, r, 'read');
        return true;
      } catch (_e) {
        return false;
      }
    }).map((r) => ({
      key: r.key,
      category: r.category,
      name: r.name,
      description: r.description,
      filters: r.filters,
    }));
  }

  static async preview(actor, reportKey, query) {
    const report = REPORTS.find((r) => r.key === reportKey);
    if (!report) throw ApiError.notFound('Report not found', 'REPORT_NOT_FOUND');
    enforceReportAccess(actor, report, 'read');

    const page = Math.max(1, parseIntSafe(query.page, 1));
    const limit = Math.min(500, Math.max(1, parseIntSafe(query.limit, 50)));
    const offset = (page - 1) * limit;

    const filtersRaw = pick(query, report.filters);
    const filters = applyBranchScope(actor, filtersRaw);

    const result = await ReportsSql.runPreview({
      businessId: actor.businessId,
      reportKey,
      filters,
      pagination: { limit, offset },
    });

    return {
      report: { key: report.key, name: report.name, category: report.category },
      filters,
      columns: result.columns,
      rows: result.rows,
      summary: result.summary || {},
      pagination: {
        page,
        limit,
        total: result.total,
        pages: Math.ceil((result.total || 0) / limit),
      },
    };
  }

  static async export(actor, reportKey, query) {
    const report = REPORTS.find((r) => r.key === reportKey);
    if (!report) throw ApiError.notFound('Report not found', 'REPORT_NOT_FOUND');
    enforceReportAccess(actor, report, 'export');

    const format = String(query.format || 'csv').toLowerCase();
    const filtersRaw = pick(query, report.filters);
    const filters = applyBranchScope(actor, filtersRaw);

    // Exports default to a capped row count to protect the system.
    const maxRows = Math.min(20000, Math.max(1, parseIntSafe(query.max_rows, 5000)));
    const result = await ReportsSql.runExport({
      businessId: actor.businessId,
      reportKey,
      filters,
      maxRows,
    });

    const title = `${report.category} — ${report.name}`;
    const stamp = nowDatePart();
    const base = `${safeFilePart(report.key)}_${stamp}`;

    if (format === 'csv') {
      const csv = buildCsv(result.columns, result.rows);
      return {
        filename: `${base}.csv`,
        contentType: 'text/csv; charset=utf-8',
        buffer: Buffer.from(csv, 'utf8'),
      };
    }

    if (format === 'xlsx') {
      const buf = await buildXlsx(title, result.columns, result.rows, result.summary);
      return {
        filename: `${base}.xlsx`,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from(buf),
      };
    }

    if (format === 'pdf') {
      const pdf = await buildPdf(title, result.columns, result.rows, result.summary, filters);
      return {
        filename: `${base}.pdf`,
        contentType: 'application/pdf',
        buffer: Buffer.from(pdf),
      };
    }

    throw ApiError.badRequest('Invalid export format', 'INVALID_EXPORT_FORMAT');
  }
}

module.exports = ReportsService;
