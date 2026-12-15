const express = require('express');
const productController = require('../controllers/product.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', productController.create);
router.get('/', productController.list);
router.get('/:id', productController.get);
router.put('/:id', productController.update);
router.delete('/:id', productController.delete);

module.exports = router;
