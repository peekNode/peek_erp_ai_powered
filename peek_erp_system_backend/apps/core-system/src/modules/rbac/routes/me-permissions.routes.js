const express = require('express');
const MePermissionsController = require('../controllers/me-permissions.controller');

const router = express.Router();

/**
 * @route   GET /cs/api/v1/me/permissions
 * @desc    Get current user's effective permissions (direct + via groups)
 * @access  Authenticated
 */
router.get('/permissions', MePermissionsController.getMyPermissions);

module.exports = router;
