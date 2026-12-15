const bcrypt = require('bcrypt');
const PasswordPolicy = require('../policies/password.policy');

class PasswordService {
  static async hash(password) {
    PasswordPolicy.validate(password);
    return bcrypt.hash(password, 12);
  }

  static async verify(password, hash) {
    return bcrypt.compare(password, hash);
  }
}

module.exports = PasswordService;
