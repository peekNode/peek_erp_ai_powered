const express = require('express');
const subCategoryController = require('../controllers/subCategory.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', subCategoryController.create);
router.get('/', subCategoryController.list);
router.get('/:id', subCategoryController.get);
router.put('/:id', subCategoryController.update);
router.delete('/:id', subCategoryController.delete);

module.exports = router;
