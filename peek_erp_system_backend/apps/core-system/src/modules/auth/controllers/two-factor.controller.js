const ApiResponse = require('../../../utils/ApiResponse');
const TwoFactorService = require('../services/two-factor.service');
const TwoFactorValidator = require('../validators/two-factor.validator');
const ApiError = require('../../../utils/ApiError');

class TwoFactorController {
  static _getUser(req, next) {
    const userUuid = req.context?.user_uuid;
    if (!userUuid) {
      next(ApiError.unauthorized('Authentication required'));
      return null;
    }
    return userUuid;
  }

  static async enable(req, res, next) {
    try {
      const userUuid = TwoFactorController._getUser(req, next);
      if (!userUuid) return;
      const result = await TwoFactorService.enable(userUuid);
      return res.json(
        ApiResponse.success(result, 'Scan QR code then call /auth/2fa/verify to activate'),
      );
    } catch (err) {
      next(err);
    }
  }

  static async verify(req, res, next) {
    try {
      const userUuid = TwoFactorController._getUser(req, next);
      if (!userUuid) return;
      TwoFactorValidator.validateVerify(req.body);
      const result = await TwoFactorService.verifyAndActivate(userUuid, req.body.code);
      return res.json(ApiResponse.success(result, '2FA activated'));
    } catch (err) {
      next(err);
    }
  }

  static async disable(req, res, next) {
    try {
      const userUuid = TwoFactorController._getUser(req, next);
      if (!userUuid) return;
      TwoFactorValidator.validateDisable(req.body);
      const result = await TwoFactorService.disable(userUuid, req.body.code);
      return res.json(ApiResponse.success(result, '2FA disabled'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = TwoFactorController;
