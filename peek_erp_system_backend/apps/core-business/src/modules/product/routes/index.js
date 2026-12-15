const express = require('express');

const brandRoutes = require('./brand.routes');
const categoryRoutes = require('./category.routes');
const subCategoryRoutes = require('./subCategory.routes');
const productRoutes = require('./product.routes');

const router = express.Router();

router.use('/brands', brandRoutes);
router.use('/categories', categoryRoutes);
router.use('/sub-categories', subCategoryRoutes);
router.use('/', productRoutes); // default /products

module.exports = router;
