const express = require('express');
const chequeController = require('../controllers/cheque.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', chequeController.create);
router.get('/', chequeController.list);
router.put('/:id/status', chequeController.setStatus);

module.exports = router;
