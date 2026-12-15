const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const UserService = require('../services/user.service');
const UserValidator = require('../validators/user.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class UserController {
  static async create(req, res, next) {
    try {
      UserValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      if (!actor.userUuid) return next(ApiError.unauthorized('Authentication required'));
      const user = await UserService.createUser(actor, req.body);
      return res.status(201).json(ApiResponse.success(user, 'User created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const actor = buildActorContext(req);
      if (!actor.userUuid) return next(ApiError.unauthorized('Authentication required'));
      const result = await UserService.listUsers(actor, req.query);
      return res.json(ApiResponse.success(result, 'Users retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getMe(req, res, next) {
    try {
      const userUuid = req.context?.user_uuid;
      if (!userUuid) return next(ApiError.unauthorized('Authentication required'));
      const user = await UserService.getMyProfile(userUuid);
      return res.json(ApiResponse.success(user, 'Profile retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async updateMe(req, res, next) {
    try {
      const userUuid = req.context?.user_uuid;
      if (!userUuid) return next(ApiError.unauthorized('Authentication required'));
      UserValidator.validateUpdateMe(req.body);
      const user = await UserService.updateMyProfile(userUuid, req.body);
      return res.json(ApiResponse.success(user, 'Profile updated'));
    } catch (err) {
      next(err);
    }
  }

  static async getOne(req, res, next) {
    try {
      const actor = buildActorContext(req);
      if (!actor.userUuid) return next(ApiError.unauthorized('Authentication required'));
      UserValidator.validateUuid(req.params.uuid, 'user uuid');
      const user = await UserService.getUser(actor, req.params.uuid);
      return res.json(ApiResponse.success(user, 'User retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const actor = buildActorContext(req);
      if (!actor.userUuid) return next(ApiError.unauthorized('Authentication required'));
      UserValidator.validateUuid(req.params.uuid, 'user uuid');
      UserValidator.validateUpdate(req.body);
      const user = await UserService.updateUser(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(user, 'User updated'));
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      const actor = buildActorContext(req);
      if (!actor.userUuid) return next(ApiError.unauthorized('Authentication required'));
      UserValidator.validateUuid(req.params.uuid, 'user uuid');
      const result = await UserService.deleteUser(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, result.message));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = UserController;
