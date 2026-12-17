'use strict';

const crypto = require('crypto');

/**
 * 1. Monthly and yearly versions of a plan may share a name.
 * 2. Adds the plans that are sold: Starter, Professional (monthly and yearly) and Enterprise.
 *    Plans from before stay valid for the businesses that have them, but are not offered any more.
 * 3. Subscriptions had no end date, so nothing ever ended. Each running one gets the date of its
 *    next payment. If that has already passed, the business gets 30 days from today, so that nobody
 *    is locked out by the update itself.
 */

const NOBODY = '00000000-0000-0000-0000-000000000000';
const GRACE_DAYS = 7;
const TRANSITION_DAYS = 30;

const STARTER = {
  plan_type: 'paid',
  description: 'One shop with everything for the daily work: billing, stock, purchases, customers, suppliers and finance.',
  max_users: 2,
  max_branches: 1,
  feature_config: { modules: 'core', reports: 'basic', support: 'standard', ai_monthly_tokens: 200000 },
};
const PROFESSIONAL = {
  plan_type: 'paid',
  description: 'Growing businesses: all modules with hire purchase and analytics, all reports and more of the AI assistant.',
  max_users: 10,
  max_branches: 3,
  feature_config: { modules: 'all', reports: 'advanced', support: 'priority', ai_monthly_tokens: 2000000 },
};
const PLANS = [
  { name: 'Starter', billing_cycle: 'monthly', price: 5000, ...STARTER },
  { name: 'Starter', billing_cycle: 'yearly', price: 50000, ...STARTER },
  { name: 'Professional', billing_cycle: 'monthly', price: 10000, ...PROFESSIONAL },
  { name: 'Professional', billing_cycle: 'yearly', price: 100000, ...PROFESSIONAL },
  {
    name: 'Enterprise',
    billing_cycle: 'custom',
    price: null,
    plan_type: 'enterprise',
    description: 'Many branches. Users, branches, use of the AI assistant and price are agreed individually.',
    max_users: null,
    max_branches: null,
    feature_config: { modules: 'all', reports: 'dedicated', support: 'dedicated', ai_monthly_tokens: null },
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const run = (sql, replacements = {}) => queryInterface.sequelize.query(sql, { transaction, replacements });

      await run('ALTER TABLE subscription_plan DROP CONSTRAINT IF EXISTS subscription_plan_name_type_unique');
      await run('DROP INDEX IF EXISTS subscription_plan_name_type_unique');

      await run('UPDATE subscription_plan SET is_public = false, updated_at = now() WHERE deleted_at IS NULL');
      await run(
        `UPDATE subscription_plan SET grace_period_days = :grace, updated_at = now()
          WHERE grace_period_days = 0 AND plan_type IN ('paid', 'enterprise')`,
        { grace: GRACE_DAYS },
      );

      const [users] = await run("SELECT uuid FROM users WHERE account_type = 'system' ORDER BY created_at LIMIT 1");
      for (const plan of PLANS) {
        await run(
          `INSERT INTO subscription_plan (uuid, name, description, plan_type, billing_cycle, price, trial_days,
                  grace_period_days, max_users, max_branches, feature_config, is_active, is_public, version,
                  created_by, created_at, updated_at)
           SELECT :uuid, :name, :description, :plan_type, :billing_cycle, :price, 0,
                  :grace, :max_users, :max_branches, :feature_config, true, true,
                  COALESCE(MAX(version), 0) + 1, :created_by, now(), now()
             FROM subscription_plan WHERE name = :name AND billing_cycle = :billing_cycle`,
          {
            ...plan,
            uuid: crypto.randomUUID(),
            grace: GRACE_DAYS,
            feature_config: JSON.stringify(plan.feature_config),
            created_by: users[0]?.uuid || NOBODY,
          },
        );
      }
      await run(
        `CREATE UNIQUE INDEX subscription_plan_name_cycle_version_unique
             ON subscription_plan (name, billing_cycle, version) WHERE deleted_at IS NULL`,
      );

      await run(
        `UPDATE subscription s
            SET end_date = d.day, next_billing_date = d.day, grace_period_ends_at = NULL, updated_at = now()
           FROM (SELECT uuid,
                        CASE WHEN wanted >= (now() AT TIME ZONE 'Asia/Colombo')::date THEN wanted
                             ELSE (now() AT TIME ZONE 'Asia/Colombo')::date + ${TRANSITION_DAYS} END AS day
                   FROM (SELECT uuid, CASE WHEN status = 'trialing' AND trial_ends_at IS NOT NULL
                                           THEN (trial_ends_at AT TIME ZONE 'Asia/Colombo')::date
                                           ELSE COALESCE(end_date, next_billing_date) END AS wanted
                           FROM subscription
                          WHERE status IN ('active', 'trialing', 'past_due') AND deleted_at IS NULL) x
                  WHERE wanted IS NOT NULL) d
          WHERE d.uuid = s.uuid`,
      );
    });
  },

  async down(queryInterface) {
    // The dates stay: the previous version does not mind them
    await queryInterface.sequelize.transaction(async (transaction) => {
      const run = (sql, replacements = {}) => queryInterface.sequelize.query(sql, { transaction, replacements });
      await run('DROP INDEX IF EXISTS subscription_plan_name_cycle_version_unique');
      await run(
        `DELETE FROM subscription_plan p
          WHERE is_public AND name IN ('Starter', 'Professional', 'Enterprise')
            AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.subscription_plan_uuid = p.uuid)`,
      );
      await run('UPDATE subscription_plan SET is_public = true WHERE deleted_at IS NULL');
    });
  },
};
