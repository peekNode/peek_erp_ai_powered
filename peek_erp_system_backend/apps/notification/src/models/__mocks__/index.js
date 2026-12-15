const mockModel = () => ({
  findAll: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  findByPk: jest.fn().mockResolvedValue(null),
  create: jest.fn().mockImplementation((data) => Promise.resolve({ uuid: 'test-uuid', ...data })),
  update: jest.fn().mockResolvedValue([1]),
  destroy: jest.fn().mockResolvedValue(1),
  save: jest.fn().mockResolvedValue({}),
});

module.exports = {
  NotificationEvent: mockModel(),
  PushNotification: mockModel(),
  SmsNotification: mockModel(),
  EmailNotification: mockModel(),
  Sequelize: jest.fn(),
  sequelize: {
    sync: jest.fn().mockResolvedValue({}),
    authenticate: jest.fn().mockResolvedValue({}),
  },
};
