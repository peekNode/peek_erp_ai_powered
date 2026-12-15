'use strict';

/**
 * Business Routes
 * Base: /cs/api/v1/businesses
 *
 * POST   /                    → Create business         [SUPER_ADMIN / super_admin role type]
 * GET    /                    → List businesses          [super_admin, admin, owner]
 * GET    /:uuid               → Get single business     [super_admin, admin, owner]
 * PATCH  /:uuid               → Update business         [super_admin]
 * DELETE /:uuid               → Soft delete business    [super_admin]
 */

const express = require('express');
const BusinessController = require('../controllers/business.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

// ── Write operations (SUPER ADMIN only) ─────────────────────────────────────

/**
 * @swagger
 * /cs/api/v1/businesses:
 *   post:
 *     summary: Create a new business
 *     tags: [Business]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BusinessCreate'
 *     responses:
 *       201:
 *         description: Business created
 *       400:
 *         description: Validation error
 *       403:
 *         description: Insufficient permissions
 */
router.post('/', requireRoleType('super_admin'), BusinessController.create);

/**
 * @swagger
 * /cs/api/v1/businesses/{uuid}:
 *   patch:
 *     summary: Update a business
 *     tags: [Business]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BusinessUpdate'
 *     responses:
 *       200:
 *         description: Business updated
 */
router.patch('/:uuid', requireRoleType('super_admin'), BusinessController.update);

/**
 * @swagger
 * /cs/api/v1/businesses/{uuid}:
 *   delete:
 *     summary: Soft-delete a business
 *     tags: [Business]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Business deleted
 */
router.delete('/:uuid', requireRoleType('super_admin'), BusinessController.remove);

// ── Read operations (super_admin, admin, owner) ──────────────────────────────

/**
 * @swagger
 * /cs/api/v1/businesses:
 *   get:
 *     summary: List businesses with pagination and filters
 *     tags: [Business]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10 } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: name, schema: { type: string } }
 *       - { in: query, name: industry_type, schema: { type: string } }
 *       - { in: query, name: country, schema: { type: string } }
 *       - { in: query, name: sort, schema: { type: string, default: created_at } }
 *       - { in: query, name: order, schema: { type: string, enum: [ASC, DESC], default: DESC } }
 *     responses:
 *       200:
 *         description: List of businesses with pagination
 */
router.get(
  '/',
  // custom = business staff roles; results are scoped to the caller's own business
  requireRoleType('super_admin', 'admin', 'owner', 'branch_manager', 'custom'),
  BusinessController.list,
);

/**
 * @swagger
 * /cs/api/v1/businesses/{uuid}:
 *   get:
 *     summary: Get a single business by UUID
 *     tags: [Business]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Business object
 *       404:
 *         description: Business not found
 */
router.get(
  '/:uuid',
  // custom = business staff roles; results are scoped to the caller's own business
  requireRoleType('super_admin', 'admin', 'owner', 'branch_manager', 'custom'),
  BusinessController.getOne,
);

module.exports = router;
