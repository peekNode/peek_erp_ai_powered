const jwt = require('jsonwebtoken');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const customerDisplayService = require('../services/customerDisplay.service');

const CUSTOMER_DISPLAY_TOKEN_TTL_SECONDS = parseInt(
  process.env.CUSTOMER_DISPLAY_TOKEN_TTL_SECONDS || '28800', // 8 hours
  10,
);

function requireBranchParam(req) {
  const branchUuid = req.params.branchUuid || req.params.branch_uuid;
  if (!branchUuid) throw ApiError.badRequest('branchUuid is required', 'VALIDATION_ERROR');
  return branchUuid;
}

class CustomerDisplayController {
  async getBranchConfig(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      const data = await customerDisplayService.getBranchConfig(branchUuid);
      return res.json(ApiResponse.success(data, 'Customer display config retrieved.'));
    } catch (err) {
      next(err);
    }
  }

  async setEnabled(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      const enabled = !!req.body?.enabled;
      const userUuid = req.context?.user_uuid;
      const cfg = await customerDisplayService.setEnabled(branchUuid, enabled, userUuid);
      return res.json(ApiResponse.success(cfg, 'Customer display setting updated.'));
    } catch (err) {
      next(err);
    }
  }

  async updateInterval(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      const interval = Number(req.body?.carousel_interval_ms);
      if (!Number.isFinite(interval) || interval < 1000) {
        throw ApiError.badRequest('carousel_interval_ms must be >= 1000', 'VALIDATION_ERROR');
      }
      const userUuid = req.context?.user_uuid;
      const cfg = await customerDisplayService.updateInterval(branchUuid, interval, userUuid);
      return res.json(ApiResponse.success(cfg, 'Carousel interval updated.'));
    } catch (err) {
      next(err);
    }
  }

  async uploadBrandingImage(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      const userUuid = req.context?.user_uuid;
      const file = req.file;
      if (!file) throw ApiError.badRequest('image file is required', 'VALIDATION_ERROR');

      const { publicUrl } = customerDisplayService.saveUpload({
        branchUuid,
        kind: 'branding',
        originalName: file.originalname || 'branding.png',
        buffer: file.buffer,
      });

      const cfg = await customerDisplayService.setBrandingImage(branchUuid, publicUrl, userUuid);
      return res.json(ApiResponse.success({ config: cfg }, 'Branding image updated.'));
    } catch (err) {
      next(err);
    }
  }

  async uploadPromotion(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      const userUuid = req.context?.user_uuid;
      const file = req.file;
      if (!file) throw ApiError.badRequest('image file is required', 'VALIDATION_ERROR');

      const { publicUrl } = customerDisplayService.saveUpload({
        branchUuid,
        kind: 'promotions',
        originalName: file.originalname || 'promotion.png',
        buffer: file.buffer,
      });

      const promo = await customerDisplayService.createPromotion(branchUuid, publicUrl, userUuid);
      return res.status(201).json(ApiResponse.success(promo, 'Promotion created.'));
    } catch (err) {
      next(err);
    }
  }

  async updatePromotion(req, res, next) {
    try {
      const uuid = req.params.uuid;
      const userUuid = req.context?.user_uuid;
      const patch = {};
      if (req.body?.is_active !== undefined) patch.is_active = !!req.body.is_active;
      if (req.body?.sort_order !== undefined) patch.sort_order = Number(req.body.sort_order);
      const promo = await customerDisplayService.updatePromotion(uuid, patch, userUuid);
      return res.json(ApiResponse.success(promo, 'Promotion updated.'));
    } catch (err) {
      next(err);
    }
  }

  async deletePromotion(req, res, next) {
    try {
      const uuid = req.params.uuid;
      const userUuid = req.context?.user_uuid;
      await customerDisplayService.deletePromotion(uuid, userUuid);
      return res.json(ApiResponse.success({ ok: true }, 'Promotion deleted.'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * Pairing endpoint: returns a short-lived token usable by the public customer display.
   * Token is verified by notification socket server (JWT_SECRET) and by public config endpoints.
   */
  /** For the POS: is the customer display switched on for this branch? */
  async status(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      const enabled = await customerDisplayService.isEnabled(branchUuid);
      return res.json(ApiResponse.success({ enabled }, 'Customer display status retrieved.'));
    } catch (err) {
      next(err);
    }
  }

  async pair(req, res, next) {
    try {
      const branchUuid = requireBranchParam(req);
      if (!(await customerDisplayService.isEnabled(branchUuid))) {
        throw ApiError.badRequest(
          'The customer display is switched off for this branch (Settings > Customer Display).',
          'CUSTOMER_DISPLAY_OFF',
        );
      }
      const businessUuid = req.context?.business_uuid || null;

      const secret = process.env.JWT_SECRET || 'your_secret_here';
      const token = jwt.sign(
        {
          role: 'CUSTOMER_DISPLAY',
          ...(businessUuid ? { business_id: businessUuid } : {}),
          branch_id: branchUuid,
        },
        secret,
        { expiresIn: CUSTOMER_DISPLAY_TOKEN_TTL_SECONDS },
      );

      const baseUrl = process.env.CUSTOMER_DISPLAY_BASE_URL || '';
      const customer_display_url = `${baseUrl}/customer-display?token=${encodeURIComponent(token)}`;
      return res.json(
        ApiResponse.success(
          {
            pairing_token: token,
            customer_display_url,
            expires_in: CUSTOMER_DISPLAY_TOKEN_TTL_SECONDS,
          },
          'Pair token generated.',
        ),
      );
    } catch (err) {
      next(err);
    }
  }

  /**
   * Public: get config + active promotions for a branch.
   * Requires a valid pairing token in query param `token`.
   */
  async publicConfig(req, res, next) {
    try {
      const token = req.query?.token;
      if (!token) throw ApiError.unauthorized('pairing token is required', 'AUTH_REQUIRED');

      const secret = process.env.JWT_SECRET || 'your_secret_here';
      const decoded = jwt.verify(String(token), secret);
      const branchUuid = decoded.branch_uuid || decoded.branch_id;
      if (!branchUuid) throw ApiError.unauthorized('invalid token', 'AUTH_REQUIRED');

      const { config, promotions } = await customerDisplayService.getBranchConfig(branchUuid);
      const activePromos = (promotions || []).filter((p) => p.is_active);

      return res.json(
        ApiResponse.success(
          {
            branch_uuid: branchUuid,
            enabled: !!config?.enabled,
            branding_image_url: config?.branding_image_url || null,
            carousel_interval_ms: config?.carousel_interval_ms ?? 8000,
            promotions: activePromos.map((p) => ({
              uuid: p.uuid,
              image_url: p.image_url,
              sort_order: p.sort_order,
            })),
          },
          'Customer display config retrieved.',
        ),
      );
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new CustomerDisplayController();
