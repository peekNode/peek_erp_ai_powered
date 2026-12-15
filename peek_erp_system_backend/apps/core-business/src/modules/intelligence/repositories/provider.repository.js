'use strict';

/** The AI service a business chose. No row = the default of this installation. */

const { withTenant } = require('../db');

const audit = (q, ctx, detail) =>
  q(`INSERT INTO ai.audit_logs (business_id, user_id, action, detail) VALUES (:businessId, :userId, 'provider.change', :detail)`, {
    businessId: ctx.businessId, userId: ctx.userId, detail: JSON.stringify(detail),
  });

module.exports = {
  find: (ctx) =>
    withTenant(ctx, async (q) => {
      const [row] = await q('SELECT provider, model, secret, key_hint FROM ai.provider_settings');
      return row || null;
    }),

  save: (ctx, { provider, model, secret, keyHint }) =>
    withTenant(ctx, async (q) => {
      await q(
        `INSERT INTO ai.provider_settings (business_id, provider, model, secret, key_hint, updated_by)
         VALUES (:businessId, :provider, :model, :secret, :keyHint, :userId)
         ON CONFLICT (business_id) DO UPDATE SET provider = EXCLUDED.provider, model = EXCLUDED.model, secret = EXCLUDED.secret,
           key_hint = EXCLUDED.key_hint, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        { businessId: ctx.businessId, userId: ctx.userId, provider, model, secret, keyHint },
      );
      await audit(q, ctx, { provider, model, own_key: Boolean(secret) }); // never the key
    }),

  clear: (ctx) =>
    withTenant(ctx, async (q) => {
      await q('DELETE FROM ai.provider_settings');
      await audit(q, ctx, { provider: 'auto' });
    }),
};
