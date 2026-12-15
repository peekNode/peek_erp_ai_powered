class ApiResponse {
  static success(data, message = 'Success', metadata = {}) {
    return {
      success: true,
      message,
      data,
      ...metadata,
    };
  }

  static error(message = 'Error', errorCode = 'INTERNAL_ERROR', errors = null) {
    return {
      success: false,
      message,
      errorCode,
      errors,
    };
  }
}

module.exports = ApiResponse;
