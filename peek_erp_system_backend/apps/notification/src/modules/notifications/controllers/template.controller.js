const { NotificationTemplate } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const ApiResponse = require('../../../utils/ApiResponse');

class TemplateController {
  static async createTemplate(req, res, next) {
    try {
      const { name, type, subject_template, body_template } = req.body;
      if (!name || !type || !body_template) {
        throw ApiError.badRequest('name, type, and body_template are required');
      }

      const template = await NotificationTemplate.create({
        name,
        type,
        subject_template,
        body_template,
      });

      return res.status(201).json(ApiResponse.success(template, 'Template created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getTemplates(req, res, next) {
    try {
      const templates = await NotificationTemplate.findAll();
      return res.json(ApiResponse.success(templates, 'Templates retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getTemplate(req, res, next) {
    try {
      const { uuid } = req.params;
      const template = await NotificationTemplate.findByPk(uuid);

      if (!template) {
        throw ApiError.notFound('Template not found');
      }

      return res.json(ApiResponse.success(template, 'Template retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async updateTemplate(req, res, next) {
    try {
      const { uuid } = req.params;
      const { name, type, subject_template, body_template } = req.body;

      const template = await NotificationTemplate.findByPk(uuid);
      if (!template) {
        throw ApiError.notFound('Template not found');
      }

      await template.update({ name, type, subject_template, body_template });

      return res.json(ApiResponse.success(template, 'Template updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async deleteTemplate(req, res, next) {
    try {
      const { uuid } = req.params;
      const template = await NotificationTemplate.findByPk(uuid);

      if (!template) {
        throw ApiError.notFound('Template not found');
      }

      await template.destroy();

      return res.json(ApiResponse.success(null, 'Template deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = TemplateController;
