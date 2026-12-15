const express = require('express');

const bankRoutes = require('./bank.routes');
const transactionRoutes = require('./transaction.routes');
const creditRoutes = require('./credit.routes');
const chequeRoutes = require('./cheque.routes');

const router = express.Router();

router.use('/banks', bankRoutes);
router.use('/transactions', transactionRoutes);
router.use('/credits', creditRoutes);
router.use('/cheques', chequeRoutes);

module.exports = router;
