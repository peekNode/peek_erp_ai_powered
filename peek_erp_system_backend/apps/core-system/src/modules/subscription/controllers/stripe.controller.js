'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const StripeCheckoutService = require('../services/stripeCheckout.service');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');
const { getStripe, requireWebhookSecret } = require('../services/stripe.service');

class StripeController {
  static async createCheckoutSession(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const data = await StripeCheckoutService.createCheckoutSession(actor, req.body || {});
      return res.status(201).json(ApiResponse.success(data, 'Stripe checkout session created'));
    } catch (e) {
      next(e);
    }
  }

  /**
   * Stripe webhook endpoint must receive the raw body.
   * This route should be mounted with express.raw({ type: 'application/json' }).
   */
  static async webhook(req, res, next) {
    try {
      const stripe = getStripe();
      const secret = requireWebhookSecret();
      const sig = req.headers['stripe-signature'];
      const event = stripe.webhooks.constructEvent(req.rawBody, sig, secret);

      const result = await StripeCheckoutService.handleWebhookEvent(event);
      return res.json({ received: true, ...result });
    } catch (e) {
      next(e);
    }
  }
}

module.exports = StripeController;
