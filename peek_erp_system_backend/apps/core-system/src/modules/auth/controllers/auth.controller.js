const ApiResponse = require('../../../utils/ApiResponse');
const AuthService = require('../services/auth.service');
const UserService = require('../../users/services/user.service');
const TwoFactorService = require('../services/two-factor.service');
const AuthValidator = require('../validators/auth.validator');
const TwoFactorValidator = require('../validators/two-factor.validator');

class AuthController {
  static async login(req, res, next) {
    try {
      AuthValidator.validateLogin(req.body);
      const result = await AuthService.login(req.body.email, req.body.password, {
        remember: req.body.remember === true,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return res.json(
        ApiResponse.success(result, result.requires_2fa ? '2FA required' : 'Login successful'),
      );
    } catch (err) {
      next(err);
    }
  }

  static async refresh(req, res, next) {
    try {
      AuthValidator.validateRefresh(req.body);
      const result = await AuthService.refresh(req.body.refresh_token, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return res.json(ApiResponse.success(result, 'Token refreshed'));
    } catch (err) {
      next(err);
    }
  }

  static async logout(req, res, next) {
    try {
      const userUuid = req.context?.user_uuid;
      if (!userUuid)
        return next(require('../../../utils/ApiError').unauthorized('Authentication required'));
      const refreshToken = req.body.refresh_token;
      const result = await AuthService.logout(userUuid, refreshToken);
      return res.json(ApiResponse.success(result, 'Logged out successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async logoutAll(req, res, next) {
    try {
      const userUuid = req.context?.user_uuid;
      if (!userUuid)
        return next(require('../../../utils/ApiError').unauthorized('Authentication required'));
      const result = await AuthService.logoutAll(userUuid);
      return res.json(ApiResponse.success(result, 'Logged out from all devices'));
    } catch (err) {
      next(err);
    }
  }

  static async completeTwoFactorLogin(req, res, next) {
    try {
      TwoFactorValidator.validateCompleteLogin(req.body);
      const { temp_token, code } = req.body;

      // Decode user UUID from temp token (no full auth — just decode sub)
      const jwt = require('jsonwebtoken');
      const env = require('../../../config/env');
      let payload;
      try {
        payload = jwt.verify(temp_token, env.JWT_SECRET);
      } catch {
        return next(
          require('../../../utils/ApiError').unauthorized('Invalid or expired temp token'),
        );
      }

      const result = await TwoFactorService.completeTwoFactorLogin(payload.sub, code, {
        remember: req.body.remember === true,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return res.json(ApiResponse.success(result, 'Login successful'));
    } catch (err) {
      next(err);
    }
  }

  static async me(req, res, next) {
    try {
      const userUuid = req.context?.user_uuid;
      if (!userUuid) {
        return next(require('../../../utils/ApiError').unauthorized('Authentication required'));
      }
      const user = await UserService.getMyProfile(userUuid);
      return res.json(ApiResponse.success(user, 'Profile retrieved'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = AuthController;
