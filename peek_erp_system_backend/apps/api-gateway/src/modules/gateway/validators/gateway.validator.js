function validateRequired(fields, data) {
  const missing = [];

  fields.forEach((field) => {
    if (data[field] === undefined || data[field] === null) {
      missing.push(field);
    }
  });

  return {
    valid: missing.length === 0,
    missing,
  };
}

function validateRequest(schema, req) {
  try {
    if (!schema) return { valid: true };

    const result = validateRequired(schema.required || [], req.body);

    if (!result.valid) {
      return {
        valid: false,
        errors: result.missing,
      };
    }

    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      errors: ['Validation error'],
    };
  }
}

module.exports = {
  validateRequest,
};
