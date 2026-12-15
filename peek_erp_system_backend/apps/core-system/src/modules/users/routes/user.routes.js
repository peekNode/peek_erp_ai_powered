const express = require('express');
const UserController = require('../controllers/user.controller');
const { requirePermission } = require('../../../middlewares/rbac.middleware');

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Users
 *   description: User lifecycle management (CRUD + profile)
 *
 * /users/me:
 *   get:
 *     tags: [Users]
 *     summary: Get my profile
 *     description: Returns the authenticated user's own profile including active roles, permissions summary, and security metadata (2FA status, last login, etc.).
 *     operationId: getMyProfile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile data returned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               data:
 *                 uuid: 550e8400-e29b-41d4-a716-446655440000
 *                 email: user@example.com
 *                 username: johndoe
 *                 first_name: John
 *                 last_name: Doe
 *                 status: active
 *                 userRoles:
 *                   - role: { uuid: ..., name: Admin, role_type: admin }
 *                 security:
 *                   two_factor_enabled: false
 *                   last_login_at: 2026-03-24T09:00:00.000Z
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   patch:
 *     tags: [Users]
 *     summary: Update my profile
 *     description: Update own username, first_name, or last_name. Email is not self-changeable — contact admin.
 *     operationId: updateMyProfile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               username:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 32
 *                 example: johndoe_updated
 *               first_name:
 *                 type: string
 *                 example: John
 *               last_name:
 *                 type: string
 *                 example: Doe
 *     responses:
 *       200:
 *         description: Profile updated
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *
 * /users:
 *   post:
 *     tags: [Users]
 *     summary: Create a new user
 *     description: |
 *       Creates a new user account. Requires `USER:USER:CREATE` permission.
 *       - Optionally assigns a role (hierarchy-checked — cannot assign role above actor level)
 *       - Forces password change on first login
 *       - Cannot create `system` account type via API
 *     operationId: createUser
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, username]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: newuser@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 description: Min 8 chars, uppercase, lowercase, number, special char
 *                 example: TempP@ss123!
 *               username:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 32
 *                 example: newuser
 *               first_name:
 *                 type: string
 *                 example: Jane
 *               last_name:
 *                 type: string
 *                 example: Doe
 *               account_type:
 *                 type: string
 *                 enum: [external, internal]
 *                 default: external
 *               role_uuid:
 *                 type: string
 *                 format: uuid
 *                 description: Optional role to assign (must be below actor's own role level)
 *                 example: f81d4fae-7dec-11d0-a765-00a0c91e6bf6
 *     responses:
 *       201:
 *         description: User created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         description: Insufficient permissions or privilege escalation attempt
 *       409:
 *         description: Email or username already exists
 *   get:
 *     tags: [Users]
 *     summary: List users (admin)
 *     description: |
 *       Returns a paginated list of users. Requires `USER:USER:LIST` permission.
 *       System accounts are hidden from non-system actors.
 *     operationId: listUsers
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *           maximum: 100
 *         description: Records per page (max 100)
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by email, username, first_name, or last_name
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, inactive, locked]
 *         description: Filter by user status
 *       - in: query
 *         name: account_type
 *         schema:
 *           type: string
 *           enum: [external, internal, super_admin]
 *         description: Filter by account type
 *     responses:
 *       200:
 *         description: Paginated list returned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               data:
 *                 users: []
 *                 pagination:
 *                   total: 42
 *                   page: 1
 *                   limit: 20
 *                   pages: 3
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *
 * /users/{uuid}:
 *   get:
 *     tags: [Users]
 *     summary: Get user by UUID
 *     description: Returns a single user including their active roles. Requires `USER:USER:READ` permission.
 *     operationId: getUserById
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 550e8400-e29b-41d4-a716-446655440000
 *     responses:
 *       200:
 *         description: User data returned
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: User not found
 *   patch:
 *     tags: [Users]
 *     summary: Update user (admin)
 *     description: |
 *       Update a user's email, username, name, or status. Requires `USER:USER:UPDATE` permission.
 *       Cannot modify system accounts.
 *     operationId: updateUser
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               username:
 *                 type: string
 *               first_name:
 *                 type: string
 *               last_name:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [active, inactive, locked]
 *     responses:
 *       200:
 *         description: User updated
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: User not found
 *       409:
 *         description: Email or username already in use
 *   delete:
 *     tags: [Users]
 *     summary: Delete user (soft delete)
 *     description: |
 *       Soft-deletes a user and revokes all their role assignments.
 *       Requires `USER:USER:DELETE` permission.
 *       Cannot delete your own account or system accounts.
 *     operationId: deleteUser
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: uuid
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: User deleted
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               message: User deleted successfully
 *       400:
 *         description: Cannot delete your own account
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: User not found
 */

// /users/me — own profile (no special permission required, just authenticated)
router.get('/me', UserController.getMe);
router.patch('/me', UserController.updateMe);

// /users — admin CRUD
router.post('/', requirePermission('USER:USER:CREATE'), UserController.create);
router.get('/', requirePermission('USER:USER:LIST'), UserController.list);
router.get('/:uuid', requirePermission('USER:USER:READ'), UserController.getOne);
router.patch('/:uuid', requirePermission('USER:USER:UPDATE'), UserController.update);
router.delete('/:uuid', requirePermission('USER:USER:DELETE'), UserController.remove);

module.exports = router;
