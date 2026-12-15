class ChangePasswordDTO {
  constructor({ current_password, new_password }) {
    this.current_password = current_password;
    this.new_password = new_password;
  }
}

module.exports = ChangePasswordDTO;
