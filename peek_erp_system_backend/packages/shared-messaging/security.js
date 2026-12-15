const crypto = require('crypto');

function signMessage(msg, secret) {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(JSON.stringify(msg));
  return hmac.digest('hex');
}

function verifySignature(msg, signature, secret) {
  const expected = signMessage(msg, secret);
  return expected === signature;
}

module.exports = { signMessage, verifySignature };
