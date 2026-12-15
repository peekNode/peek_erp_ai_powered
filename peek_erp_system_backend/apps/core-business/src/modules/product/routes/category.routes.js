const express = require('express');
const categoryController = require('../controllers/category.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', categoryController.create);
router.get('/', categoryController.list);
router.get('/:id', categoryController.get);
router.put('/:id', categoryController.update);
router.delete('/:id', categoryController.delete);

module.exports = router;
