'use strict';

const ApiError = require('../../../../utils/ApiError');
const { prepare } = require('../../actions/service');
const { TYPES, mayPrepare } = require('../../actions/types');

module.exports = [
  {
    name: 'prepare_action',
    description:
      'Only when the user asks for it: prepare drafts for a person to approve. purchase_order: to suppliers. stock_transfer: from_branch to branch. expired_write_off. Leave items out to let the system work out products and quantities; give items only with quantities the user stated.',
    permissions: [],
    allowed: (permissions) => Object.keys(TYPES).some((type) => mayPrepare(permissions, type)),
    writes: true, // creates a draft: never cached, never repeated from a saved answer
    params: ['branch'],
    properties: {
      type: { type: 'string', enum: Object.keys(TYPES) },
      from_branch: { type: 'string' },
      supplier: { type: 'string' },
      items: {
        type: 'array',
        maxItems: 30,
        items: {
          type: 'object',
          properties: { product: { type: 'string' }, quantity: { type: 'number' } },
          required: ['product', 'quantity'],
          additionalProperties: false,
        },
      },
    },
    required: ['type'],
    async run({ user, scope, branch, args, findBranch }) {
      const from = args.from_branch ? findBranch(args.from_branch) : null;
      if (args.from_branch && !from) throw ApiError.forbidden(`No access to a branch called "${args.from_branch}".`);
      const { ids, drafts, notes } = await prepare(user, args.type, {
        scope, branch, from, supplier: args.supplier, items: args.items?.length ? args.items : null,
      });
      return {
        snapshot: true,
        note: notes.join('\n'),
        blocks: ids.length ? [{ type: 'actions', title: 'actions', ids, items: drafts.map((d) => describe(user, d)) }] : [],
      };
    },
  },
];

const describe = (user, { type, payload, amount }) => ({
  text: [
    type,
    payload.from_branch_id && `from ${user.branchName(payload.from_branch_id)}`,
    user.branchName(payload.branch_id),
    payload.supplier,
    `${payload.lines.length} products: ${payload.lines.slice(0, 3).map((l) => l.product).join(', ')}`,
    `total ${Math.round(amount)}`,
  ].filter(Boolean).join('|'),
});
