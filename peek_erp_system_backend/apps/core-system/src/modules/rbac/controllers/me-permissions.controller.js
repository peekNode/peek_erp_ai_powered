const ApiResponse = require('../../../utils/ApiResponse');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');

class MePermissionsController {
  static async getMyPermissions(req, res, next) {
    try {
      const actor = buildActorContext(req);
      let permissions = [...(actor.permissions || new Set())];
      let lockedModules = [];
      // The menu must not offer what the plan of the business does not include
      if (actor.businessUuid && !actor.isPlatform) {
        const access = await SubscriptionAccess.getAccess(actor.businessUuid);
        permissions = SubscriptionAccess.allowedPermissions(access, permissions);
        lockedModules = SubscriptionAccess.lockedModules(access);
      }
      return res.json(ApiResponse.success({ permissions, locked_modules: lockedModules }, 'My effective permissions retrieved'));
    } catch (error) {
      next(error);
    }
  }
}

module.exports = MePermissionsController;
