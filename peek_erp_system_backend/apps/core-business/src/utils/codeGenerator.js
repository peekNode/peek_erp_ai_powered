/**
 * Auto-generates a unique, sequential code for a given entity per business.
 *
 * Format: {PREFIX}-{zero_padded_sequence}   e.g.  BRD-0001, CAT-0042, PRD-0007
 *
 * The sequence is derived by counting ALL rows for the business (including
 * soft-deleted ones via paranoid:false) so codes are never recycled after a
 * delete. If the derived candidate already exists (rare concurrent-create race),
 * the function keeps incrementing until it finds a free slot.
 *
 * @param {string} prefix        Short uppercase prefix (e.g. 'BRD')
 * @param {string} businessId    UUID of the owning business
 * @param {object} repository    Repository with countAllForBusiness(businessId)
 *                               and findByBusinessAndCode(businessId, code)
 * @param {number} [padding=4]   Zero-padding width (default 4 → "0001")
 * @returns {Promise<string>}    The unique generated code
 */
async function generateCode(prefix, businessId, repository, padding = 4) {
  const totalCount = await repository.countAllForBusiness(businessId);
  let sequence = totalCount + 1;

  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = `${prefix}-${String(sequence).padStart(padding, '0')}`;
    const existing = await repository.findByBusinessAndCode(businessId, candidate);
    if (!existing) return candidate;
    sequence++;
  }

  // Extremely unlikely fallback: use a timestamp-derived suffix
  return `${prefix}-${Date.now().toString().slice(-6)}`;
}

module.exports = { generateCode };
