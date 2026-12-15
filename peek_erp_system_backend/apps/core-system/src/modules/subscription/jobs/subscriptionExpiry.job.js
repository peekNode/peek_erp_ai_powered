'use strict';

const { Op } = require('sequelize');
const { Subscription, SubscriptionPlan } = require('../../../models');
const { SUBSCRIPTION_STATUS } = require('../constants/subscription.constants');
const { notifySubscriptionExpired } = require('../../../services/notificationClient.service');

function toDateOnly(d) {
  const dt = new Date(d);
  return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
}

async function runSubscriptionExpiryJob() {
  const today = toDateOnly(new Date());

  const expiring = await Subscription.findAll({
    where: {
      status: {
        [Op.in]: [
          SUBSCRIPTION_STATUS.ACTIVE,
          SUBSCRIPTION_STATUS.PAST_DUE,
          SUBSCRIPTION_STATUS.SUSPENDED,
        ],
      },
      end_date: { [Op.not]: null, [Op.lt]: today },
    },
    limit: 500,
  });

  for (const sub of expiring) {
    try {
      await sub.update({ status: SUBSCRIPTION_STATUS.EXPIRED }, { userId: sub.created_by || null });
      notifySubscriptionExpired(sub.business_id);
    } catch (_e) {
      // best-effort
    }
  }
}

function startSubscriptionExpiryJob() {
  const intervalMs = parseInt(
    process.env.SUBSCRIPTION_EXPIRY_JOB_INTERVAL_MS || String(60 * 60 * 1000),
    10,
  );
  setTimeout(() => runSubscriptionExpiryJob().catch(() => {}), 10_000);
  setInterval(() => runSubscriptionExpiryJob().catch(() => {}), intervalMs);
}

module.exports = {
  startSubscriptionExpiryJob,
  runSubscriptionExpiryJob,
};
