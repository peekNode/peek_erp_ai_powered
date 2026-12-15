const { sequelize } = require('./src/config/database');
const { PushNotification } = require('./src/models');

async function test() {
  try {
    await sequelize.authenticate();
    console.log('Connected');
    await PushNotification.findAll({
      where: { user_id: '00000000-0000-0000-0000-000000000000' },
      order: [['createdAt', 'DESC']],
    });
    console.log('Query success');
  } catch (e) {
    console.error('Query Failed ERRROR:', e);
  } finally {
    process.exit();
  }
}
test();
