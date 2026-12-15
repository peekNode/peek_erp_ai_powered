const express = require('express');
const AuthController = require('./controllers/auth.controller');
const PasswordController = require('./controllers/password.controller');
const PinController = require('./controllers/pin.controller');
const TwoFactorController = require('./controllers/two-factor.controller');
const {
  loginRateLimit,
  otpRateLimit,
  passwordResetRateLimit,
} = require('../../middlewares/rate-limit.middleware');

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// SWAGGER COMPONENT DEFINITIONS (defined once at module scope)
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * components:
 *   securitySchemes:
 *     bearerAuth:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 *       description: JWT access token obtained from /auth/login
 *
 *   schemas:
 *     ApiResponse:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *           example: true
 *         message:
 *           type: string
 *         data:
 *           type: object
 *
 *     ErrorResponse:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *           example: false
 *         message:
 *           type: string
 *         error_code:
 *           type: string
 *
 *     TokenPair:
 *       type: object
 *       properties:
 *         access_token:
 *           type: string
 *           example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *         refresh_token:
 *           type: string
 *           example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *         token_type:
 *           type: string
 *           example: Bearer
 *         expires_in:
 *           type: integer
 *           example: 900
 *
 *   responses:
 *     Unauthorized:
 *       description: Authentication required or failed
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *           example:
 *             success: false
 *             error_code: UNAUTHORIZED
 *             message: Invalid credentials
 *     Forbidden:
 *       description: Insufficient permissions
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *     ValidationError:
 *       description: Request body validation failed
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *           example:
 *             success: false
 *             error_code: VALIDATION_ERROR
 *             message: email is required
 *     RateLimitError:
 *       description: Too many requests
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 */

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/login
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/login:
 *   post:
 *     tags: [Authentication]
 *     summary: Login with email and password
 *     description: |
 *       Authenticates a user with email + password. Returns JWT tokens on success.
 *       If the account has 2FA enabled, returns `requires_2fa: true` and a `temp_token`
 *       instead. Pass `temp_token` + TOTP `code` to `POST /auth/2fa/login` to complete login.
 *     operationId: login
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: admin@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: P@ssw0rd2025!
 *     responses:
 *       200:
 *         description: Login successful — returns JWT tokens OR 2FA challenge
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             examples:
 *               success:
 *                 summary: Standard login
 *                 value:
 *                   success: true
 *                   message: Login successful
 *                   data:
 *                     access_token: eyJhbGc...
 *                     refresh_token: eyJhbGc...
 *                     token_type: Bearer
 *                     expires_in: 900
 *               twoFaRequired:
 *                 summary: 2FA challenge
 *                 value:
 *                   success: true
 *                   message: 2FA required
 *                   data:
 *                     requires_2fa: true
 *                     temp_token: eyJhbGc...
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         description: Account inactive or locked
 *       429:
 *         $ref: '#/components/responses/RateLimitError'
 */
router.post('/login', loginRateLimit, AuthController.login);

// ─────────────────────────────────────────────────────────────────────────────
// GET /auth/me
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/me:
 *   get:
 *     tags: [Authentication]
 *     summary: Get my profile context
 *     description: Returns the authenticated user's profile, roles, and permissions.
 *     operationId: getMe
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile context returned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get('/me', AuthController.me);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/refresh
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     tags: [Authentication]
 *     summary: Refresh access token
 *     description: |
 *       Uses a valid refresh token to issue a new access token + rotated refresh token.
 *       The old refresh token is revoked after use (rotation policy).
 *     operationId: refreshToken
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refresh_token]
 *             properties:
 *               refresh_token:
 *                 type: string
 *                 example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *     responses:
 *       200:
 *         description: New token pair issued
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         description: Refresh token invalid, expired, or revoked
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/refresh', AuthController.refresh);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/logout
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/logout:
 *   post:
 *     tags: [Authentication]
 *     summary: Logout (revoke refresh token)
 *     description: |
 *       Revokes the provided refresh token so it cannot be used again.
 *       Updates `last_logout_at` on the user's security profile.
 *       Requires a valid access token in the Authorization header.
 *     operationId: logout
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refresh_token]
 *             properties:
 *               refresh_token:
 *                 type: string
 *                 example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *     responses:
 *       200:
 *         description: Logged out successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               message: Logged out successfully
 *               data:
 *                 message: Logged out successfully
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/logout', AuthController.logout);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/logout-all
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/logout-all:
 *   post:
 *     tags: [Authentication]
 *     summary: Logout from all devices
 *     description: Revokes ALL refresh tokens for the authenticated user, effectively logging out all active sessions.
 *     operationId: logoutAll
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All sessions terminated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/logout-all', AuthController.logoutAll);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/change-password
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/change-password:
 *   post:
 *     tags: [Password Management]
 *     summary: Change password (authenticated)
 *     description: |
 *       Allows an authenticated user to change their password.
 *       Requires the current password for verification.
 *       All existing refresh tokens are revoked after a successful change.
 *     operationId: changePassword
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [old_password, new_password]
 *             properties:
 *               old_password:
 *                 type: string
 *                 format: password
 *                 example: OldP@ss123!
 *               new_password:
 *                 type: string
 *                 format: password
 *                 description: Must contain uppercase, lowercase, number and special character (min 8 chars)
 *                 example: NewP@ss456!
 *     responses:
 *       200:
 *         description: Password changed successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         description: Wrong current password or weak new password
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/change-password', PasswordController.changePassword);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/forgot-password
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/forgot-password:
 *   post:
 *     tags: [Password Management]
 *     summary: Request a password reset token
 *     description: |
 *       Generates a secure reset token valid for 60 minutes.
 *       In production this would be emailed to the user.
 *       Always returns the same message to prevent email enumeration.
 *       **In non-production environments the token is returned in the response for testing.**
 *     operationId: forgotPassword
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *     responses:
 *       200:
 *         description: Reset token generated (always succeeds to prevent enumeration)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               message: If that email exists, a reset link has been sent.
 *               data:
 *                 reset_token: a3b8e...
 *                 expires_in_minutes: 60
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       429:
 *         $ref: '#/components/responses/RateLimitError'
 */
router.post('/forgot-password', passwordResetRateLimit, PasswordController.forgotPassword);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/reset-password
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/reset-password:
 *   post:
 *     tags: [Password Management]
 *     summary: Reset password using a reset token
 *     description: |
 *       Validates the reset token (obtained via /auth/forgot-password) and sets a new password.
 *       The token is single-use and expires after 60 minutes.
 *       All active sessions are revoked after a successful reset.
 *     operationId: resetPassword
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, token, new_password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *               token:
 *                 type: string
 *                 description: Reset token from /auth/forgot-password
 *                 example: a3b8e2c4f5d6...
 *               new_password:
 *                 type: string
 *                 format: password
 *                 description: Must be strong (uppercase, lowercase, number, special char, min 8)
 *                 example: NewP@ss789!
 *     responses:
 *       200:
 *         description: Password reset successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         description: Invalid or expired token
 *         $ref: '#/components/responses/ValidationError'
 */
router.post('/reset-password', PasswordController.resetPassword);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/set-pin
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/set-pin:
 *   post:
 *     tags: [PIN Management]
 *     summary: Set a PIN for the account
 *     description: Sets a numeric PIN (4-8 digits) for use in sensitive operations. Can only be called once — use /auth/change-pin to update.
 *     operationId: setPin
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pin]
 *             properties:
 *               pin:
 *                 type: string
 *                 pattern: '^\d{4,8}$'
 *                 example: "123456"
 *     responses:
 *       201:
 *         description: PIN set successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       409:
 *         description: PIN already set
 */
router.post('/set-pin', PinController.setPin);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/change-pin
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/change-pin:
 *   post:
 *     tags: [PIN Management]
 *     summary: Change the account PIN
 *     description: Changes an existing PIN. Requires current PIN for verification.
 *     operationId: changePin
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [current_pin, new_pin]
 *             properties:
 *               current_pin:
 *                 type: string
 *                 pattern: '^\d{4,8}$'
 *                 example: "123456"
 *               new_pin:
 *                 type: string
 *                 pattern: '^\d{4,8}$'
 *                 example: "654321"
 *     responses:
 *       200:
 *         description: PIN changed successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         description: Incorrect current PIN or invalid format
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/change-pin', PinController.changePin);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/verify-pin
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/verify-pin:
 *   post:
 *     tags: [PIN Management]
 *     summary: Verify PIN for sensitive operations
 *     description: Checks a PIN against the stored hash. Use this before performing sensitive operations.
 *     operationId: verifyPin
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pin]
 *             properties:
 *               pin:
 *                 type: string
 *                 pattern: '^\d{4,8}$'
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: PIN verified
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               message: PIN verified
 *               data:
 *                 verified: true
 *       400:
 *         description: Incorrect PIN
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/verify-pin', PinController.verifyPin);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/2fa/enable
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/2fa/enable:
 *   post:
 *     tags: [Two-Factor Authentication]
 *     summary: Step 1 — Enable 2FA (generate secret + QR code)
 *     description: |
 *       Generates a TOTP secret and QR code. Scan the QR with Google Authenticator or any
 *       TOTP-compatible app. Then call `/auth/2fa/verify` with a code to activate.
 *       2FA is NOT active until verified.
 *     operationId: enable2fa
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Secret and QR code generated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               data:
 *                 secret: JBSWY3DPEHPK3PXP
 *                 qr_code: data:image/png;base64,...
 *                 otpauth_url: otpauth://totp/PeekERP:user@example.com?secret=...
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       409:
 *         description: 2FA already enabled
 */
router.post('/2fa/enable', TwoFactorController.enable);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/2fa/verify
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/2fa/verify:
 *   post:
 *     tags: [Two-Factor Authentication]
 *     summary: Step 2 — Verify TOTP code and activate 2FA
 *     description: |
 *       Confirms 2FA setup by verifying the first TOTP code from your authenticator app.
 *       Returns 8 recovery codes — **save them now, they will not be shown again**.
 *     operationId: verify2fa
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code:
 *                 type: string
 *                 description: 6-digit TOTP code from your authenticator app
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: 2FA activated — recovery codes returned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               message: 2FA activated successfully
 *               data:
 *                 recovery_codes: [ABCD-EFGH, IJKL-MNOP]
 *                 warning: Save these recovery codes. They will not be shown again.
 *       400:
 *         description: Invalid TOTP code
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/2fa/verify', otpRateLimit, TwoFactorController.verify);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/2fa/disable
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/2fa/disable:
 *   post:
 *     tags: [Two-Factor Authentication]
 *     summary: Disable 2FA
 *     description: Disables 2FA for the account. Requires current TOTP code or recovery code for confirmation.
 *     operationId: disable2fa
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code:
 *                 type: string
 *                 description: Current TOTP code or a recovery code
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: 2FA disabled
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         description: Invalid code or 2FA not enabled
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.post('/2fa/disable', otpRateLimit, TwoFactorController.disable);

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/2fa/login — Complete login after 2FA challenge
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/2fa/login:
 *   post:
 *     tags: [Two-Factor Authentication]
 *     summary: Complete login with 2FA code
 *     description: |
 *       After login returns `requires_2fa: true`, pass the `temp_token` and TOTP
 *       `code` here to complete authentication and receive full JWT tokens.
 *       Recovery codes can also be used as the `code`.
 *     operationId: complete2faLogin
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [temp_token, code]
 *             properties:
 *               temp_token:
 *                 type: string
 *                 description: Temporary token received from /auth/login when 2FA is required
 *                 example: eyJhbGc...
 *               code:
 *                 type: string
 *                 description: 6-digit TOTP code or recovery code
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Login completed — full JWT tokens returned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *             example:
 *               success: true
 *               message: Login successful
 *               data:
 *                 access_token: eyJhbGc...
 *                 refresh_token: eyJhbGc...
 *                 token_type: Bearer
 *                 expires_in: 900
 *       400:
 *         description: Invalid TOTP code or temp_token
 *       429:
 *         $ref: '#/components/responses/RateLimitError'
 */
router.post('/2fa/login', otpRateLimit, AuthController.completeTwoFactorLogin);

module.exports = router;
