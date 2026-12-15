const ApiError = require('../../../utils/ApiError');
const ReportsService = require('../services/reports.service');

class ReportsController {
  static async catalog(req, res, next) {
    try {
      const actor = req.reportsActor;
      const catalog = ReportsService.getCatalog(actor);
      return res.json({ success: true, message: 'Report catalog', data: catalog });
    } catch (err) {
      return next(err);
    }
  }

  static async preview(req, res, next) {
    try {
      const actor = req.reportsActor;
      const { reportKey } = req.params;
      const result = await ReportsService.preview(actor, reportKey, req.query);
      return res.json({ success: true, message: 'Report preview', data: result });
    } catch (err) {
      return next(err);
    }
  }

  static async export(req, res, next) {
    try {
      const actor = req.reportsActor;
      const { reportKey } = req.params;
      const format = String(req.query.format || 'csv').toLowerCase();

      if (!['csv', 'xlsx', 'pdf'].includes(format)) {
        throw ApiError.badRequest('Invalid export format', 'INVALID_EXPORT_FORMAT');
      }

      const out = await ReportsService.export(actor, reportKey, { ...req.query, format });
      res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
      res.setHeader('Content-Type', out.contentType);
      return res.status(200).send(out.buffer);
    } catch (err) {
      return next(err);
    }
  }
}

module.exports = ReportsController;
