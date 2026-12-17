'use strict';

/**
 * The trusted context of a question. Everything that decides access comes from headers the
 * API gateway sets after checking the session (see business-access.middleware.js there):
 * business, user, permissions and branch scope. The browser may only ask to narrow the
 * view to one of the branches it is already allowed to see.
 */

const ApiError = require('../../../utils/ApiError');
const { getDirectory, getAiSettings } = require('../data/directory');
const { today } = require('../tools/periods');
const { NAMES, detectLanguage } = require('../locales');
const prompts = require('../prompts');
const { redact } = require('../safety/redact');
const { planOf } = require('../../../utils/plan');

function permissionSet(header) {
  try {
    const list = JSON.parse(header || '[]');
    return new Set((Array.isArray(list) ? list : []).map((c) => String(c).toUpperCase()));
  } catch {
    return new Set();
  }
}

async function buildContext(req, { branchId = null } = {}) {
  const { business_id: businessId, user_uuid: userId, branch_scope: branchScope, roles } = req.user;
  const [directory, settings] = await Promise.all([
    getDirectory(businessId),
    getAiSettings(businessId, userId),
  ]);

  const branches = directory.branches.filter((b) => !branchScope || branchScope.includes(b.uuid));
  if (!branches.length) throw ApiError.forbidden('You have no access to any branch');
  const selectedBranch = branchId ? branches.find((b) => b.uuid === branchId) : null;
  if (branchId && !selectedBranch) throw ApiError.forbidden('This branch is outside your access');

  // The plan of the business sets the upper limit; the business may choose a lower one (0 = none)
  const planTokens = planOf(req).ai_monthly_tokens;
  if (planTokens !== null) {
    const allowed = Math.max(1, planTokens); // 0 would mean "no limit" below
    settings.monthlyTokenLimit = settings.monthlyTokenLimit > 0 ? Math.min(settings.monthlyTokenLimit, allowed) : allowed;
  }

  const permissions = permissionSet(req.headers['x-user-permissions']);
  const branchNames = new Map(directory.branches.map((b) => [b.uuid, b.name]));
  const staffNames = new Map(directory.staff.map((s) => [s.uuid, s.name]));
  const accessibleBranchIds = branchScope ? branches.map((b) => b.uuid) : null;

  return {
    businessId,
    userId,
    businessName: directory.business.name,
    currency: directory.business.currency || 'LKR',
    role: (roles || []).map((r) => (typeof r === 'string' ? r : r?.name)).filter(Boolean)[0] || 'staff',
    permissions,
    permissionKey: [...permissions].sort().join(','),
    branches,
    hiddenBranches: directory.branches.filter((b) => !branches.includes(b)),
    accessibleBranchIds, // null = every branch
    selectedBranch,
    scope: {
      businessId,
      branchIds: selectedBranch ? [selectedBranch.uuid] : accessibleBranchIds,
    },
    settings,
    timezone: settings.timezone,
    day: today(settings.timezone),
    branchName: (id) => branchNames.get(id) || 'Unknown branch',
    staffName: (id) => staffNames.get(id) || 'Former employee',
  };
}

/** Language of the texts this service writes itself (headings, alerts, notices). */
function interfaceLanguage(settings, text = '') {
  return NAMES[settings.language] || detectLanguage(text);
}

/** The text around one question. Anything that changes per request belongs here, not in system.txt. */
function buildTurn(ctx, { question, data, report }) {
  const fixed = NAMES[ctx.settings.language];
  return prompts.render('turn', {
    now: new Intl.DateTimeFormat('en-CA', {
      timeZone: ctx.timezone,
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date()),
    timezone: ctx.timezone,
    currency: ctx.currency,
    business: ctx.businessName,
    role: ctx.role,
    branches: ctx.branches.map((b) => b.name).join(', '),
    focus: ctx.selectedBranch ? `branch selected on screen: ${ctx.selectedBranch.name}` : '',
    data: data ? `<data tool="${data.tool}">\n${data.content}\n</data>` : '',
    style: prompts.load(report ? 'style.report' : `style.${ctx.settings.style.toLowerCase()}`),
    language: prompts.load(`language.${fixed || 'auto'}`),
    question: redact(question),
  });
}

module.exports = { buildContext, buildTurn, interfaceLanguage };
