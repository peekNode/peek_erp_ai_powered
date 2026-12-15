const express = require('express');
const contactController = require('../controllers/contact.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router({ mergeParams: true }); // For capturing supplier_uuid natively

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', contactController.create);
router.get('/', contactController.list);
router.put('/:id', contactController.update);
router.delete('/:id', contactController.delete);

module.exports = router;
