class ApiResponse {
  constructor(success, message, data = null, details = null) {
    this.success = success;
    this.message = message;
    if (data !== null) this.data = data;
    if (details !== null) this.details = details;
  }

  static success(res, message, data = null, statusCode = 200) {
    return res.status(statusCode).json(new ApiResponse(true, message, data));
  }

  static created(res, message, data = null) {
    return ApiResponse.success(res, message, data, 201);
  }

  static noContent(res) {
    return res.status(204).send();
  }
}

module.exports = ApiResponse;
