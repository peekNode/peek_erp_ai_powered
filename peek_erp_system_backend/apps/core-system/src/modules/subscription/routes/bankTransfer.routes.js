'use strict';

const express = require('express');
const multer = require('multer');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');
const BankTransferController = require('../controllers/bankTransfer.controller');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Business owner/admin submits bank transfer proof
router.post(
  '/submit',
  requireRoleType('super_admin', 'admin', 'owner'),
  upload.single('receipt'),
  BankTransferController.submit,
);

// Super-admin review queue
router.get(
  '/admin/submissions',
  requireRoleType('super_admin'),
  BankTransferController.listPending,
);
router.get(
  '/admin/submissions/:uuid/receipt',
  requireRoleType('super_admin'),
  BankTransferController.receipt,
);
router.post(
  '/admin/submissions/:uuid/approve',
  requireRoleType('super_admin'),
  express.json(),
  BankTransferController.approve,
);
router.post(
  '/admin/submissions/:uuid/reject',
  requireRoleType('super_admin'),
  express.json(),
  BankTransferController.reject,
);

module.exports = router;
