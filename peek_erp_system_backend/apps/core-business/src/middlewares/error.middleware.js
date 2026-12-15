const ApiError = require('../utils/ApiError');
const logger = require('../globals/logger');

/**
 * Standardized Error Handling Middleware
 */
const errorHandler = (err, req, res, next) => {
  let { statusCode, errorCode, message, details } = err;

  // Handle expected API Errors
  if (err instanceof ApiError) {
    logger.warn(`API Error: [${errorCode}] ${message}`);
  }
  // Handle Sequelize Validation Errors
  else if (
    err.name === 'SequelizeValidationError' ||
    err.name === 'SequelizeUniqueConstraintError'
  ) {
    statusCode = 400;
    errorCode = 'VALIDATION_ERROR';
    message = 'Data validation failed';
    details = err.errors.map((e) => ({ field: e.path, message: e.message }));
    logger.warn(`Sequelize Validation Error: ${message}`, details);
  }
  // Handle specific database errors (like Foreign Key violations)
  else if (err.name === 'SequelizeForeignKeyConstraintError') {
    statusCode = 400;
    errorCode = 'FOREIGN_KEY_ERROR';
    message =
      'Operation violates foreign key constraints (referenced record does not exist or is in use)';
    logger.warn(`Foreign Key Error: ${message}`, err);
  }
  // Handle unknown/internal errors
  else {
    statusCode = 500;
    errorCode = 'INTERNAL_SERVER_ERROR';
    message = 'An unexpected error occurred';
    details = process.env.NODE_ENV === 'development' ? err.message : null;
    logger.error(`Internal Server Error: ${err.message}`, { stack: err.stack, originalError: err });
  }

  const errorResponse = {
    success: false,
    message,
    error_code: errorCode,
  };

  if (details) {
    errorResponse.details = details;
  }

  res.status(statusCode || 500).json(errorResponse);
};

module.exports = errorHandler;
