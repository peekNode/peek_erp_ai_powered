'use strict';

/**
 * Subscription state of a user's business, for the API gateway (gateway-secret only, no JWT).
 * The business comes from the user's account, not from a header the browser can change.
 *
 * GET /cs/internal/subscription-status?user_uuid=
 *  → { state, message } state: platform | none | active | ending_soon | grace | blocked
 */

const express = require('express');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const RbacResolverService = require('../../rbac/services/rbac-resolver.service');
const Access = require('../services/subscriptionAccess.service');
const { ACCESS_STATE } = require('../constants/subscription.constants');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { user_uuid: userUuid } = req.query;
    if (!userUuid) throw ApiError.badRequest('user_uuid is required', 'VALIDATION_ERROR');
    const ctx = await RbacResolverService.resolveUserContext(userUuid);
    if (ctx.isPlatform || !ctx.businessUuid) {
      return res.json(ApiResponse.success({ state: 'platform', message: null }));
    }
    const access = await Access.getAccess(ctx.businessUuid);
    const message = access.state === ACCESS_STATE.BLOCKED ? Access.blockedMessage(access) : null;
    return res.json(ApiResponse.success({ state: access.state, message }));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
