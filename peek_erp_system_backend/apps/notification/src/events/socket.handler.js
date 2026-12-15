const jwt = require('jsonwebtoken');

/**
 * Validates a JWT and extracts the user_uuid and role_uuid
 */
const authenticateSocket = (socket, next) => {
  const token =
    socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];

  if (!token) {
    return next(new Error('Authentication Error: Token missing'));
  }

  try {
    // We should use the same JWT_SECRET mapped in the environment
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach decoded user info to the socket
    socket.user = {
      uuid: decoded.sub, // The standard subject claim in the ERP system
      role_uuid: decoded.role_uuid, // Custom claim for role
    };

    next();
  } catch (err) {
    return next(new Error('Authentication Error: Invalid token'));
  }
};

/**
 * Handles new socket connections and orchestrates room joining for targeted pushes.
 */
const setupSocketHandlers = (io) => {
  // Apply authentication middleware
  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const { uuid, role_uuid } = socket.user;

    console.log(`[Socket.io] Client connected: User ${uuid}`);

    // Join user-specific room for targeted individual notifications
    socket.join(`user_${uuid}`);

    // Join role-specific room for role-based broadcast notifications
    if (role_uuid) {
      socket.join(`role_${role_uuid}`);
      console.log(`[Socket.io] User ${uuid} joined room role_${role_uuid}`);
    }

    // Join a global room for all authenticated users
    socket.join('authenticated_users');

    socket.on('disconnect', () => {
      console.log(`[Socket.io] Client disconnected: User ${uuid}`);
    });
  });
};

module.exports = { setupSocketHandlers };
