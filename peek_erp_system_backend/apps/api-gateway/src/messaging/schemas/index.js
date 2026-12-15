function validate(schema, data) {
  try {
    if (!schema) return true;

    const missingFields = [];

    schema.required?.forEach((field) => {
      if (data[field] === undefined) {
        missingFields.push(field);
      }
    });

    if (missingFields.length > 0) {
      return {
        valid: false,
        errors: missingFields,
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

module.exports = { validate };
