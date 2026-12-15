class ApiError extends Error {
  constructor(statusCode, message, errorCode = 'SERVER_ERROR', metadata = null) {
    super(message);

    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.metadata = metadata;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message = 'Bad Request', errorCode = 'BAD_REQUEST') {
    return new ApiError(400, message, errorCode);
  }

  static unauthorized(message = 'Unauthorized', errorCode = 'UNAUTHORIZED') {
    return new ApiError(401, message, errorCode);
  }

  static forbidden(message = 'Forbidden', errorCode = 'FORBIDDEN') {
    return new ApiError(403, message, errorCode);
  }

  static notFound(message = 'Not Found', errorCode = 'NOT_FOUND') {
    return new ApiError(404, message, errorCode);
  }

  static conflict(message = 'Conflict', errorCode = 'CONFLICT', metadata = null) {
    return new ApiError(409, message, errorCode, metadata);
  }

  static tooManyRequests(message = 'Too Many Requests', errorCode = 'RATE_LIMIT_EXCEEDED') {
    return new ApiError(429, message, errorCode);
  }

  static internal(message = 'Internal Server Error', errorCode = 'SERVER_ERROR') {
    return new ApiError(500, message, errorCode);
  }
}

module.exports = ApiError;
