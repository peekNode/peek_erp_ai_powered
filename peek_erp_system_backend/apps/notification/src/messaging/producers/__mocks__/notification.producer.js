module.exports = {
  publish: jest.fn().mockResolvedValue({
    uuid: 'mock-event-uuid',
    notification_id: 'mock-notif-id',
  }),
};
