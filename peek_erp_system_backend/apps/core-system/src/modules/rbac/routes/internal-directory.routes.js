'use strict';

/**
 * Internal business directory (gateway-secret only, no JWT).
 *
 * core-business stores branch and user uuids but not their names.
 *
 * GET /cs/internal/directory?business_uuid=
 *  → { business: { uuid, name, currency }, branches: [{ uuid, name }], staff: [{ uuid, name }] }
 */

const express = require('express');
const { Business, Branch, User } = require('../../../models');
const ApiResponse = require('../../../utils/ApiResponse');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { business_uuid: businessUuid } = req.query;
    const business = businessUuid && (await Business.findByPk(businessUuid));
    if (!business) return res.json(ApiResponse.success(null, 'Business not found'));

    const [branches, staff] = await Promise.all([
      Branch.findAll({ where: { business_uuid: businessUuid }, order: [['created_at', 'ASC']] }),
      User.findAll({
        where: { business_uuid: businessUuid },
        attributes: ['uuid', 'first_name', 'last_name'],
      }),
    ]);
    return res.json(
      ApiResponse.success({
        business: { uuid: business.uuid, name: business.name, currency: business.default_currency },
        branches: branches.map((b) => ({ uuid: b.uuid, name: b.name })),
        staff: staff.map((u) => ({ uuid: u.uuid, name: `${u.first_name} ${u.last_name}`.trim() })),
      }),
    );
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
