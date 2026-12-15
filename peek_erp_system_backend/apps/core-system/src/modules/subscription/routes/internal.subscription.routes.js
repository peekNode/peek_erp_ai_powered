'use strict';

/**
 * Internal subscription check (gateway-secret only, no JWT).
 *
 * The gateway's subscription guard asks about a *business*, for any signed-in user.
 * The public GET /subscriptions/active is limited to owners and admins, so using it
 * made the guard read a cashier's 403 as "no subscription".
 *
 * GET /cs/internal/subscription-status?business_uuid=  → { active }
 */

const express = require('express');
const { Op } = require('sequelize');
const { Subscription } = require('../../../models');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const { SUBSCRIPTION_STATUS } = require('../constants/subscription.constants');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { business_uuid: businessUuid } = req.query;
    if (!businessUuid) throw ApiError.badRequest('business_uuid is required', 'VALIDATION_ERROR');
    const count = await Subscription.count({
      where: {
        business_id: businessUuid,
        status: { [Op.in]: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.TRIALING] },
      },
    });
    return res.json(ApiResponse.success({ active: count > 0 }, 'Subscription status retrieved'));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
