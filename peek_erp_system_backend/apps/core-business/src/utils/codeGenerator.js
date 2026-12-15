const { sequelize } = require('../config/database');

/**
 * Takes the next number. One statement, so two tills can never get the same one.
 * `floor` is the lowest number already in use; without it only an existing counter is raised.
 */
async function takeNumber(prefix, businessId, floor) {
  const sql =
    floor === undefined
      ? `UPDATE number_counters SET last_number = last_number + 1
          WHERE business_id = :businessId AND prefix = :prefix RETURNING last_number`
      : `INSERT INTO number_counters AS c (business_id, prefix, last_number)
         VALUES (:businessId, :prefix, CAST(:floor AS BIGINT) + 1)
         ON CONFLICT (business_id, prefix)
         DO UPDATE SET last_number = GREATEST(c.last_number, CAST(:floor AS BIGINT)) + 1
         RETURNING last_number`;
  const [rows] = await sequelize.query(sql, { replacements: { businessId, prefix, floor } });
  return rows[0]?.last_number; // BIGINT arrives as text
}

/**
 * The next number of a business, e.g. SAL-0001, CAT-0042, SAL-1250000.
 *
 * There is no highest number: the zeros only fill short numbers up to `padding` digits.
 * Numbers are never used twice. One can be missing when saving failed after it was taken.
 *
 * Existing rows are only counted when the counter is new, or behind because rows were
 * imported or numbers typed in by hand.
 *
 * @param {string} prefix        Short uppercase prefix (e.g. 'BRD')
 * @param {string} businessId    UUID of the owning business
 * @param {object} repository    Repository with countAllForBusiness(businessId)
 *                               and findByBusinessAndCode(businessId, code)
 * @param {number} [padding=4]   Smallest number of digits
 * @returns {Promise<string>}    The unique generated code
 */
async function generateCode(prefix, businessId, repository, padding = 4) {
  let floor;
  for (;;) {
    const number = await takeNumber(prefix, businessId, floor);
    if (number !== undefined) {
      const code = `${prefix}-${String(number).padStart(padding, '0')}`;
      if (!(await repository.findByBusinessAndCode(businessId, code))) return code;
    }
    if (floor === undefined) floor = await repository.countAllForBusiness(businessId);
  }
}

module.exports = { generateCode };
