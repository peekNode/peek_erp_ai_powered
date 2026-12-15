const request = require('supertest');
const app = require('../../app');

describe('Health Check', () => {
  it('should return 200 and OK status', async () => {
    const response = await request(app)
      .get('/health')
      .set('x-gateway-secret', 'peek-erp-gateway-secret-2025');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.service).toBe('notification');
  });
});
