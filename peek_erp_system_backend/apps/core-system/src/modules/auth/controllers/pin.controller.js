const ApiResponse = require('../../../utils/ApiResponse');
const PinService = require('../services/pin.service');
const PinValidator = require('../validators/pin.validator');
const ApiError = require('../../../utils/ApiError');

class PinController {
  static _getUser(req, next) {
    const userUuid = req.context?.user_uuid;
    if (!userUuid) {
      next(ApiError.unauthorized('Authentication required'));
      return null;
    }
    return userUuid;
  }

  static async setPin(req, res, next) {
    try {
      const userUuid = PinController._getUser(req, next);
      if (!userUuid) return;
      PinValidator.validateSet(req.body);
      const result = await PinService.setPin(userUuid, req.body.pin);
      return res.status(201).json(ApiResponse.success(result, result.message));
    } catch (err) {
      next(err);
    }
  }

  static async changePin(req, res, next) {
    try {
      const userUuid = PinController._getUser(req, next);
      if (!userUuid) return;
      PinValidator.validateChange(req.body);
      const result = await PinService.changePin(userUuid, req.body.current_pin, req.body.new_pin);
      return res.json(ApiResponse.success(result, result.message));
    } catch (err) {
      next(err);
    }
  }

  static async verifyPin(req, res, next) {
    try {
      const userUuid = PinController._getUser(req, next);
      if (!userUuid) return;
      PinValidator.validateVerify(req.body);
      const result = await PinService.verifyPin(userUuid, req.body.pin);
      return res.json(ApiResponse.success(result, 'PIN verified'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = PinController;
