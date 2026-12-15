// Internal-only route: allows other backend services to emit Socket.io events
// to specific rooms. Protected by the gateway secret (same as all other internal routes).
const express = require('express');
const { getIO } = require('../sockets/notification.socket');

const router = express.Router();

// POST /internal/socket/emit  { room, event, payload }
router.post('/emit', (req, res) => {
  const { room, event, payload } = req.body;
  if (!room || !event) {
    return res.status(400).json({ error: 'room and event are required' });
  }

  try {
    getIO()
      .to(room)
      .emit(event, payload ?? {});
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

module.exports = router;
