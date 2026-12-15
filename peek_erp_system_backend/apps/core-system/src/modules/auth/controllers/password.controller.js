const ApiResponse = require('../../../utils/ApiResponse');
const PasswordManagementService = require('../services/password-management.service');
const PasswordValidator = require('../validators/password.validator');

class PasswordController {
  static async changePassword(req, res, next) {
    try {
      const userUuid = req.context?.user_uuid;
      if (!userUuid)
        return next(require('../../../utils/ApiError').unauthorized('Authentication required'));
      PasswordValidator.validateChangePassword(req.body);
      const result = await PasswordManagementService.changePassword(
        userUuid,
        req.body.old_password,
        req.body.new_password,
      );
      return res.json(ApiResponse.success(result, result.message));
    } catch (err) {
      next(err);
    }
  }

  static async forgotPassword(req, res, next) {
    try {
      PasswordValidator.validateForgotPassword(req.body);
      const result = await PasswordManagementService.requestPasswordReset(req.body.email);
      return res.json(ApiResponse.success(result, result.message));
    } catch (err) {
      next(err);
    }
  }

  static async resetPassword(req, res, next) {
    try {
      PasswordValidator.validateResetPassword(req.body);
      const result = await PasswordManagementService.resetPassword(
        req.body.email,
        req.body.token,
        req.body.new_password,
      );
      return res.json(ApiResponse.success(result, result.message));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = PasswordController;
