const express = require('express');
const multer = require('multer');
const { requirePermission } = require('../../../middlewares/rbac.middleware');
const controller = require('../controllers/customerDisplay.controller');
const ApiError = require('../../../utils/ApiError');
const { branchParamInScope } = require('../../../middlewares/tenant-scope.middleware');

const router = express.Router();

// Every :branchUuid route must target a branch inside the caller's business / branches
router.param('branchUuid', branchParamInScope);
// Promotions are addressed by their own uuid — scope them through their branch
router.param('uuid', async (req, res, next, uuid) => {
  try {
    const { BranchCustomerPromotion } = require('../../../models');
    const promo = await BranchCustomerPromotion.findByPk(uuid, { attributes: ['branch_uuid'] });
    if (!promo) return next(ApiError.notFound('Promotion not found', 'PROMO_NOT_FOUND'));
    return branchParamInScope(req, res, next, promo.branch_uuid);
  } catch (err) {
    return next(err);
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

// Admin (RBAC)
router.get(
  '/branch/:branchUuid',
  requirePermission(['SETTINGS:BRANCH:READ', 'SETTINGS:BRANCH:UPDATE'], { mode: 'any' }),
  controller.getBranchConfig.bind(controller),
);
router.patch(
  '/branch/:branchUuid/enabled',
  requirePermission('SETTINGS:BRANCH:UPDATE'),
  controller.setEnabled.bind(controller),
);
router.patch(
  '/branch/:branchUuid/interval',
  requirePermission('SETTINGS:BRANCH:UPDATE'),
  controller.updateInterval.bind(controller),
);
router.post(
  '/branch/:branchUuid/branding-image',
  requirePermission('SETTINGS:BRANCH:UPDATE'),
  upload.single('image'),
  controller.uploadBrandingImage.bind(controller),
);
router.post(
  '/branch/:branchUuid/promotions',
  requirePermission('SETTINGS:BRANCH:UPDATE'),
  upload.single('image'),
  controller.uploadPromotion.bind(controller),
);
router.patch(
  '/promotions/:uuid',
  requirePermission('SETTINGS:BRANCH:UPDATE'),
  controller.updatePromotion.bind(controller),
);
router.delete(
  '/promotions/:uuid',
  requirePermission('SETTINGS:BRANCH:UPDATE'),
  controller.deletePromotion.bind(controller),
);

// Any signed-in operator of the branch: does the POS use the customer display?
router.get(
  '/branch/:branchUuid/status',
  (req, _res, next) => {
    if (!req.context?.user_uuid)
      return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
    return next();
  },
  controller.status.bind(controller),
);

// Pair (operator authenticated)
router.post(
  '/branch/:branchUuid/pair',
  // Keep this endpoint extremely reliable: only require an authenticated operator
  // (gateway-forwarded user context), and avoid DB-backed RBAC lookups here.
  (req, _res, next) => {
    if (!req.context?.user_uuid)
      return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
    return next();
  },
  controller.pair.bind(controller),
);

// Public (paired token)
router.get('/public/config', controller.publicConfig.bind(controller));

module.exports = router;
