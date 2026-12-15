'use strict';

/**
 * Branch Routes
 * Base: /cs/api/v1/branches
 *
 * POST   /                    → Create branch            [super_admin, admin, owner]
 * GET    /                    → List branches (filterable)[all authenticated]
 * GET    /:uuid               → Get single branch        [all authenticated]
 * PATCH  /:uuid               → Update branch            [super_admin, admin, owner]
 * DELETE /:uuid               → Soft delete branch       [super_admin, admin, owner]
 */

const express = require('express');
const BranchController = require('../controllers/branch.controller');
const { requireRoleType } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

// ── Write operations (super_admin, admin, owner) ─────────────────────────────

/**
 * @swagger
 * /cs/api/v1/branches:
 *   post:
 *     summary: Create a new branch
 *     tags: [Branch]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BranchCreate'
 *     responses:
 *       201:
 *         description: Branch created
 *       400:
 *         description: Validation error
 *       404:
 *         description: Business not found
 *       409:
 *         description: Duplicate head office
 */
router.post('/', requireRoleType('super_admin', 'admin', 'owner'), BranchController.create);

/**
 * @swagger
 * /cs/api/v1/branches/{uuid}:
 *   patch:
 *     summary: Update a branch
 *     tags: [Branch]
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
 *             $ref: '#/components/schemas/BranchUpdate'
 *     responses:
 *       200:
 *         description: Branch updated
 */
router.patch('/:uuid', requireRoleType('super_admin', 'admin', 'owner'), BranchController.update);

/**
 * @swagger
 * /cs/api/v1/branches/{uuid}:
 *   delete:
 *     summary: Soft-delete a branch
 *     tags: [Branch]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Branch deleted
 */
router.delete('/:uuid', requireRoleType('super_admin', 'admin', 'owner'), BranchController.remove);

// ── Read operations (all authenticated roles) ────────────────────────────────

/**
 * @swagger
 * /cs/api/v1/branches:
 *   get:
 *     summary: List branches with filtering and pagination
 *     tags: [Branch]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10 } }
 *       - { in: query, name: business_uuid, schema: { type: string, format: uuid } }
 *       - { in: query, name: status, schema: { type: string, enum: [active, inactive] } }
 *       - { in: query, name: city, schema: { type: string } }
 *       - { in: query, name: sort, schema: { type: string, default: created_at } }
 *       - { in: query, name: order, schema: { type: string, enum: [ASC, DESC], default: DESC } }
 *     responses:
 *       200:
 *         description: List of branches with pagination
 */
router.get('/', BranchController.list);

/**
 * @swagger
 * /cs/api/v1/branches/{uuid}:
 *   get:
 *     summary: Get a single branch by UUID
 *     tags: [Branch]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Branch object
 *       404:
 *         description: Branch not found
 */
router.get('/:uuid', BranchController.getOne);

module.exports = router;
