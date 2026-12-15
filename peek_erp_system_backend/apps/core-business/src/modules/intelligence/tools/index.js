'use strict';

/**
 * Tool registry and executor. The model can only name a tool from this list; every call is
 * checked again here, whatever the model was shown:
 *   permission → argument schema → branch name → scope → run.
 * The business and the user come from `ctx`, never from arguments: no tool has such a
 * parameter, and unknown arguments are rejected.
 */

const Joi = require('joi');
const ApiError = require('../../../utils/ApiError');
const { LIMITS, CACHE } = require('../config');
const { toModel } = require('./blocks');
const { PERIODS, resolvePeriod, isIsoDay } = require('./periods');
const { cache, clearToolCache } = require('./cache');

const TOOLS = [
  ...require('./modules/overview'),
  ...require('./modules/sales'),
  ...require('./modules/inventory'),
  ...require('./modules/finance'),
  ...require('./modules/partners'),
  ...require('./modules/actions'),
];
const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

// The allowed periods are explained once in prompts/system.txt instead of in all tools: the
// list would otherwise be half of the tool definitions. toJoi still enforces it.
const SHARED = {
  period: { period: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' } },
  branch: { branch: { type: 'string' } },
};

for (const tool of TOOLS) {
  tool.parameters = {
    type: 'object',
    properties: Object.assign({}, tool.properties, ...tool.params.map((p) => SHARED[p])),
    required: tool.required || [],
    additionalProperties: false,
  };
  tool.schema = toJoi(tool.parameters);
}

function toJoi({ properties, required }) {
  const day = Joi.string().custom((v, h) => (isIsoDay(v) ? v : h.error('any.invalid')));
  const rule = (key, p) => {
    let s;
    if (key === 'from' || key === 'to') s = day;
    else if (key === 'period') s = Joi.string().valid(...PERIODS);
    else if (p.type === 'integer') s = Joi.number().integer().min(p.minimum ?? 0).max(p.maximum ?? 1000);
    else if (p.type === 'number') s = Joi.number().greater(0).max(100_000).precision(2);
    else if (p.type === 'array') s = Joi.array().items(toJoi(p.items)).max(p.maxItems);
    else s = Joi.string().trim().max(p.maxLength ?? 100);
    if (p.enum) s = s.valid(...p.enum);
    return required.includes(key) ? s.required() : s.empty(Joi.valid(null, ''));
  };
  return Joi.object(
    Object.fromEntries(Object.entries(properties).map(([k, p]) => [k, rule(k, p)])),
  ).unknown(false);
}

/** Does the caller hold READ or LIST on every resource the tool needs? */
function mayUse(tool, permissions) {
  if (tool.allowed) return tool.allowed(permissions);
  return tool.permissions.every((resource) =>
    ['READ', 'LIST'].some((action) => permissions.has(`BACKEND:${resource}:${action}`)),
  );
}

/** Tools this user may use, in a fixed order so the provider can cache them. */
const toolsFor = (ctx) => TOOLS.filter((t) => mayUse(t, ctx.permissions));

/** A branch the user may see, by name. Names of other branches are treated as unknown. */
function findBranch(ctx, name) {
  const norm = (s) => s.toLowerCase().replace(/\b(branch|shop|store)\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const wanted = norm(name);
  if (!wanted) return null;
  return (
    ctx.branches.find((b) => norm(b.name) === wanted) ||
    ctx.branches.find((b) => norm(b.name).includes(wanted) || wanted.includes(norm(b.name))) ||
    null
  );
}

const fail = (status, message) => ({ status, isError: true, content: message, blocks: [] });

/**
 * @param {object} ctx  from assistant/context.js
 * @param {string} name
 * @param {object} args  raw arguments from the model or the intent step
 */
async function executeTool(ctx, name, args) {
  const tool = BY_NAME.get(name);
  if (!tool) return fail('denied', 'Unknown tool.');
  if (!mayUse(tool, ctx.permissions)) return fail('denied', 'The user is not permitted to see this information.');

  const { value, error } = tool.schema.validate(args ?? undefined, { abortEarly: true });
  if (error || !value) return fail('invalid', `Invalid arguments: ${error ? error.message : 'not JSON'}`);

  // The branch selected on screen applies unless the question names another one
  let branch = ctx.selectedBranch;
  if (value.branch) {
    branch = findBranch(ctx, value.branch);
    if (!branch) {
      return fail('denied', `No access to a branch called "${value.branch}". Available: ${ctx.branches.map((b) => b.name).join(', ')}.`);
    }
  }
  const scope = {
    businessId: ctx.businessId,
    branchIds: branch ? [branch.uuid] : ctx.accessibleBranchIds,
  };
  const range = resolvePeriod(value, ctx.day);

  const key = JSON.stringify([name, value, scope, range.from, range.to, ctx.permissionKey]);
  let result = tool.writes ? null : cache.get(key);
  if (tool.writes) {
    try {
      result = await withTimeout(
        tool.run({ user: ctx, scope, branch, args: value, findBranch: (n) => findBranch(ctx, n) }),
        LIMITS.toolTimeoutMs,
      );
    } catch (e) {
      if (e instanceof ApiError) return fail('denied', e.message);
      throw e;
    }
  } else if (!result) {
    result = await withTimeout(
      tool.run({ scope, range, day: ctx.day, args: value, permissions: ctx.permissions, currency: ctx.currency, branchName: ctx.branchName, staffName: ctx.staffName }),
      LIMITS.toolTimeoutMs,
    );
    cache.set(key, result, CACHE.toolMs);
  }

  const usesPeriod = tool.params.includes('period') && !result.snapshot;
  const source = {
    tool: name,
    from: usesPeriod ? range.from : null,
    to: usesPeriod ? range.to : null,
    as_of: ctx.day,
    branch: branch ? branch.name : null,
    branches: branch ? 1 : ctx.branches.length,
  };
  const header = [
    usesPeriod
      ? `period ${range.from}..${range.to}${range.includesToday ? ' (today unfinished)' : ''}, before = ${range.prevFrom}..${range.prevTo}`
      : `as of ${ctx.day}`,
    `branch: ${branch ? branch.name : 'all'}`,
  ].join('; ');
  return {
    status: 'success',
    isError: false,
    args: value,
    blocks: result.blocks,
    source,
    note: result.note,
    content: [header, result.note, toModel(result.blocks, ctx.currency)].filter(Boolean).join('\n'),
  };
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_r, reject) => {
      timer = setTimeout(() => reject(new Error('The figures took too long to load')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

module.exports = { executeTool, toolsFor, findBranch, mayUse, TOOLS, clearToolCache };
