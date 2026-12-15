const handlebars = require('handlebars');
const { NotificationTemplate } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

class TemplateService {
  /**
   * Fetch a template from the database and compile it using Handlebars.
   *
   * @param {string} templateId - The UUID of the template.
   * @param {Object} context - The data to compile the template with.
   * @returns {Promise<{subject: string, body: string, template: Object}>}
   */
  static async compileTemplate(templateId, context = {}) {
    const template = await NotificationTemplate.findByPk(templateId);

    if (!template) {
      throw ApiError.notFound('Notification Template not found', 'TEMPLATE_NOT_FOUND');
    }

    let compiledSubject = null;
    let compiledBody = null;

    try {
      if (template.subject_template) {
        const hbsSubject = handlebars.compile(template.subject_template);
        compiledSubject = hbsSubject(context);
      }

      if (template.body_template) {
        const hbsBody = handlebars.compile(template.body_template);
        compiledBody = hbsBody(context);
      }
    } catch (error) {
      throw ApiError.internal(
        'Failed to compile template',
        'TEMPLATE_COMPILATION_ERROR',
        error.message,
      );
    }

    return {
      subject: compiledSubject,
      body: compiledBody,
      template,
    };
  }

  /**
   * Pre-compile a raw string with context (no DB lookup).
   */
  static compileRaw(templateString, context = {}) {
    if (!templateString) return null;
    try {
      const hbs = handlebars.compile(templateString);
      return hbs(context);
    } catch (error) {
      throw ApiError.internal(
        'Failed to compile raw string',
        'TEMPLATE_COMPILATION_ERROR',
        error.message,
      );
    }
  }
}

module.exports = TemplateService;
