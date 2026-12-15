const ApiResponse = require('../../../utils/ApiResponse');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class MePermissionsController {
  static async getMyPermissions(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const permissions = [...(actor.permissions || new Set())];
      return res.json(ApiResponse.success({ permissions }, 'My effective permissions retrieved'));
    } catch (error) {
      next(error);
    }
  }
}

module.exports = MePermissionsController;
