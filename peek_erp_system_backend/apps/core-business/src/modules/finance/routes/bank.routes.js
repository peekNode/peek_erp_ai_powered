const express = require('express');
const bankController = require('../controllers/bank.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');

const router = express.Router();

router.use(authMiddleware);

router.post('/', bankController.create);
router.get('/', bankController.list);
router.put('/:id/status', bankController.toggleStatus);

module.exports = router;
