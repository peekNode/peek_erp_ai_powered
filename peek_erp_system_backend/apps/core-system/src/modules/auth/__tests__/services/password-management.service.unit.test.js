jest.mock('../../../../models', () => ({ User: { findOne: jest.fn() }, UserSecurity: {} }));
jest.mock('../../../../services/mailer.service', () => ({ sendMail: jest.fn() }));
jest.mock('../../services/audit.service', () => ({ log: jest.fn() }));
jest.mock('../../services/token.service', () => ({
  generateSecureToken: jest.fn(() => 'secret-reset-token'),
  storeOtpToken: jest.fn(),
}));

const { User } = require('../../../../models');
const { sendMail } = require('../../../../services/mailer.service');
const Service = require('../../services/password-management.service');

describe('forgot password', () => {
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => jest.clearAllMocks());

  it('answers the same for known and unknown addresses and never returns the token', async () => {
    User.findOne.mockResolvedValueOnce({ uuid: 'u1', email: 'a@b.lk' }).mockResolvedValueOnce(null);
    const known = await Service.requestPasswordReset('a@b.lk');
    const unknown = await Service.requestPasswordReset('x@b.lk');
    await settle();
    expect(known).toEqual(unknown);
    expect(JSON.stringify(known)).not.toContain('secret-reset-token');
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].to).toBe('a@b.lk');
    expect(sendMail.mock.calls[0][0].text).toContain('/reset-password#token=secret-reset-token');
  });

  it('does not fail when the mail server does not answer', async () => {
    User.findOne.mockResolvedValue({ uuid: 'u1', email: 'a@b.lk' });
    sendMail.mockRejectedValue(new Error('no connection'));
    await expect(Service.requestPasswordReset('a@b.lk')).resolves.toHaveProperty('message');
    await settle();
  });
});
