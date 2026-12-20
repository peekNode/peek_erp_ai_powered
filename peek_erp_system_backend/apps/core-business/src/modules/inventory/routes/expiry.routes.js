const express = require('express');
const expiryController = require('../controllers/expiry.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', expiryController.list);
router.post('/actions', expiryController.act);

module.exports = router;
