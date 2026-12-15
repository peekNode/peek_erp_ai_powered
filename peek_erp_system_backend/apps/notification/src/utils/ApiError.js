class ApiError extends Error {
  constructor(status, message, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, code = 'BAD_REQUEST', details = null) {
    return new ApiError(400, message, code, details);
  }

  static notFound(message, code = 'NOT_FOUND', details = null) {
    return new ApiError(404, message, code, details);
  }

  static unauthorized(message, code = 'UNAUTHORIZED', details = null) {
    return new ApiError(401, message, code, details);
  }

  static forbidden(message, code = 'FORBIDDEN', details = null) {
    return new ApiError(403, message, code, details);
  }

  static internal(message, code = 'INTERNAL_ERROR', details = null) {
    return new ApiError(500, message, code, details);
  }
}

module.exports = ApiError;
