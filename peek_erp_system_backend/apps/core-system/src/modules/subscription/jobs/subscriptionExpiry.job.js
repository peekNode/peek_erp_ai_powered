'use strict';

/**
 * Runs every hour: keeps the stored status in step with the dates, and reminds the owner, the
 * admins and the super admins. Access itself does not depend on this job, see utils/period.js.
 */

const { Op } = require('sequelize');
const { Subscription, sequelize } = require('../../../models');
const logger = require('../../../globals/logger');
const { ACCESS_STATE, SUBSCRIPTION_STATUS, NOTIFICATION_TYPE } = require('../constants/subscription.constants');
const Access = require('../services/subscriptionAccess.service');
const { notify } = require('../services/subscriptionNotifier.service');
const { today, toDay, asTimestamp, readable, reminderDays, describeAccess } = require('../utils/period');

const { ACTIVE, TRIALING, PAST_DUE, EXPIRED, CANCELLED } = SUBSCRIPTION_STATUS;
const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

/** The status that belongs to the dates, and the end of the grace period once it has started. */
function wantedFields(sub, access) {
  if (sub.status === CANCELLED || !access.end_date) return null;
  if (access.state === ACCESS_STATE.GRACE) {
    return { status: PAST_DUE, grace_period_ends_at: asTimestamp(access.grace_ends_on) };
  }
  if (access.state === ACCESS_STATE.BLOCKED) return { status: EXPIRED };
  return { status: sub.status === TRIALING ? TRIALING : ACTIVE };
}

/** The message that is due today, with a key that is sent only once per period; or null. */
function dueAlert(sub, access, day = today()) {
  const plan = sub.plan?.name || 'current';
  const what = sub.status === TRIALING ? `free trial of the ${plan} plan` : `${plan} subscription`;
  if (access.state === ACCESS_STATE.ENDING_SOON) {
    const step = reminderDays(sub.plan?.billing_cycle).filter((d) => d >= access.days_left).pop();
    const after = access.cancelled
      ? 'After that day nobody of the business can sign in.'
      : access.grace_ends_on > access.end_date
        ? `Please renew it. Without a payment the system can still be used until ${readable(access.grace_ends_on)}; after that nobody of the business can sign in.`
        : 'Please renew it. Without a payment nobody of the business can sign in after that day.';
    return {
      key: `end:${step}`,
      type: sub.status === TRIALING ? NOTIFICATION_TYPE.TRIAL_ENDING_SOON : NOTIFICATION_TYPE.SUBSCRIPTION_ENDING_SOON,
      title: `Subscription ends ${inDays(access.days_left)}`,
      message: `The ${what} ends on ${readable(access.end_date)}. ${after}`,
      priority: access.days_left <= 3 ? 'HIGH' : 'WARNING',
      email: true,
    };
  }
  if (access.state === ACCESS_STATE.GRACE) {
    return {
      key: `grace:${day}`,
      type: NOTIFICATION_TYPE.GRACE_PERIOD_STARTED,
      title: access.grace_days_left === 0 ? 'Last day of the grace period' : `Grace period: ${access.grace_days_left} ${access.grace_days_left === 1 ? 'day' : 'days'} left`,
      message: `The ${what} ended on ${readable(access.end_date)}. The system can be used until ${readable(access.grace_ends_on)}. If it is not renewed by then, nobody of the business can sign in.`,
      priority: 'CRITICAL',
      email: true,
    };
  }
  if (access.state === ACCESS_STATE.BLOCKED && access.end_date) {
    return {
      key: 'blocked',
      type: NOTIFICATION_TYPE.SUBSCRIPTION_EXPIRED,
      title: 'Access blocked',
      message: `The ${what} ended on ${readable(access.end_date)} and was not renewed. Nobody of the business can sign in until the super admin renews it.`,
      priority: 'CRITICAL',
      email: true,
    };
  }
  return null;
}

async function remember(uuid, endDate, key) {
  await sequelize.transaction(async (transaction) => {
    const row = await Subscription.findByPk(uuid, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row || toDay(row.end_date) !== endDate) return; // renewed in the meantime
    const sent = row.metadata?.alerts || [];
    await row.update({ metadata: { ...(row.metadata || {}), alerts: [...sent, key].slice(-60) } }, { transaction });
  });
}

async function handle(sub) {
  const access = describeAccess(sub, sub.plan);
  const wanted = wantedFields(sub, access);
  if (wanted && (wanted.status !== sub.status || (wanted.grace_period_ends_at && !sub.grace_period_ends_at))) {
    // Only if nobody has renewed it since it was read
    await Subscription.update(wanted, { where: { uuid: sub.uuid, end_date: sub.end_date, status: sub.status } });
    Access.invalidate(sub.business_id);
  }
  const alert = dueAlert(sub, access);
  if (!alert || (sub.metadata?.alerts || []).includes(alert.key)) return;
  // Not remembered when it reached nobody, for example because the service was down: next hour again
  if (await notify(sub.business_id, alert)) await remember(sub.uuid, access.end_date, alert.key);
}

let running = false;

async function runSubscriptionExpiryJob() {
  if (running) return;
  running = true;
  try {
    const rows = await Subscription.findAll({
      where: { status: { [Op.ne]: SUBSCRIPTION_STATUS.SUSPENDED } },
      include: [{ association: 'plan', paranoid: false }, { association: 'business', required: true, attributes: ['uuid'] }],
    });
    const byBusiness = new Map();
    for (const row of rows) byBusiness.set(row.business_id, [...(byBusiness.get(row.business_id) || []), row]);
    for (const list of byBusiness.values()) {
      const sub = Access.pickCurrent(list);
      if (!sub) continue;
      try {
        await handle(sub);
      } catch (err) {
        logger.error(`Subscription ${sub.uuid} could not be checked: ${err.message}`);
      }
    }
  } finally {
    running = false;
  }
}

function startSubscriptionExpiryJob() {
  const every = parseInt(process.env.SUBSCRIPTION_EXPIRY_JOB_INTERVAL_MS || String(60 * 60 * 1000), 10);
  const run = () => runSubscriptionExpiryJob().catch((err) => logger.error(`Subscription check failed: ${err.message}`));
  setTimeout(run, 10_000);
  setInterval(run, every);
}

module.exports = { startSubscriptionExpiryJob, runSubscriptionExpiryJob, dueAlert, wantedFields };
