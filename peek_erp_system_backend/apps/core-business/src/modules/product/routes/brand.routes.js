const express = require('express');
const brandController = require('../controllers/brand.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', brandController.create);
router.get('/', brandController.list);
router.get('/:id', brandController.get);
router.put('/:id', brandController.update);
router.delete('/:id', brandController.delete);

module.exports = router;
