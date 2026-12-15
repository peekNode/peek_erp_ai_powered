class ApiResponse {
  constructor({ success, message = null, data = null, errorCode = null, traceId = null }) {
    this.success = success;
    this.message = message;
    this.data = data;
    this.errorCode = errorCode;
    this.traceId = traceId;
  }

  static success(data = null, message = 'Success', traceId = null) {
    return new ApiResponse({
      success: true,
      message,
      data,
      traceId,
    });
  }

  static error(message = 'Error', errorCode = 'SERVER_ERROR', data = null, traceId = null) {
    return new ApiResponse({
      success: false,
      message,
      data,
      errorCode,
      traceId,
    });
  }
}

module.exports = ApiResponse;
