const axios = require('axios');
const jwt = require('jsonwebtoken');

const GATEWAY_URL = 'http://localhost:8000';
const JWT_SECRET =
  'wiobgvaswncSDV289409MNKlajnopwfhweoiuadjscnvaklcqawfiocqfjIOBVASJKCNVAKNCMVASKNV';

async function generateToken(roles = [], uuid = 'test-user-uuid') {
  return jwt.sign(
    {
      sub: uuid,
      roles: roles,
      role: roles[0], // For compatibility with older singular role checks
      permissions: [],
    },
    JWT_SECRET,
    { expiresIn: '1h' },
  );
}

async function testEndpoint(name, method, path, token, body = {}) {
  try {
    const config = {
      method,
      url: `${GATEWAY_URL}${path}`,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      data: body,
    };

    console.log(`Testing [${name}] - ${method.toUpperCase()} ${path}...`);
    const response = await axios(config);
    console.log(
      `✅ Success: ${response.status} ${JSON.stringify(response.data.message || response.data)}`,
    );
    return true;
  } catch (error) {
    const status = error.response ? error.response.status : 'NETWORK_ERROR';
    const msg = error.response ? JSON.stringify(error.response.data) : error.message;
    console.log(`❌ Failed: ${status} - ${msg}`);
    return false;
  }
}

async function runTests() {
  console.log('--- Starting Notification Integration Tests ---\n');

  // 1. Health Check (Public Proxy)
  await testEndpoint('Health Check', 'get', '/api/v1/notifications/health', null);

  // 2. User Notifications (Authenticated)
  const userToken = await generateToken(['user']);
  await testEndpoint('My Notifications (User)', 'get', '/api/v1/notifications/my', userToken);

  // 3. Mark All As Read (Authenticated)
  await testEndpoint(
    'Mark All As Read (User)',
    'patch',
    '/api/v1/notifications/read-all',
    userToken,
  );

  // 4. Admin Event (Admin Required) - Should fail for User
  console.log('\nExpecting failure for User role on Admin endpoint:');
  await testEndpoint('Create Event (User)', 'post', '/api/v1/notifications/events', userToken, {
    title: 'Test',
  });

  // 5. Admin Event (Admin Required) - Should succeed for Admin
  const adminToken = await generateToken(['ADMIN']);
  await testEndpoint('Create Event (Admin)', 'post', '/api/v1/notifications/events', adminToken, {
    title: 'Test Event',
    message: 'Hello World',
    channels: ['push'],
    target: { user_uuid: '123' },
  });

  // 6. Trigger SMS (Admin Required)
  await testEndpoint('Trigger SMS (Admin)', 'post', '/api/v1/notifications/send/sms', adminToken, {
    to: '+123456789',
    message: 'SMS Test',
  });

  console.log('\n--- Tests Completed ---');
}

runTests();
