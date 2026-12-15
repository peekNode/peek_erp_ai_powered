class AuditService {
  static async log(event, metadata = {}) {
    // You can later replace with DB or event emitter
    logger.info('[AUTH_AUDIT]', {
      event,
      ...metadata,
      timestamp: new Date(),
    });
  }
}

module.exports = AuditService;
