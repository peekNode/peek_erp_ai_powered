const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let io;
const lastCustomerViewByBranch = new Map();

const initSocket = (server) => {
  io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });

  // Authentication Middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error: Missing token'));
    }

    try {
      // Decode JWT using secret
      const secret = process.env.JWT_SECRET || 'your_secret_here';
      const decodedUser = jwt.verify(token, secret);
      socket.user = decodedUser;
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(
      `[Socket] User connected: ${socket.id} (User: ${socket.user.uuid || socket.user.user_uuid})`,
    );

    const userId = socket.user.sub || socket.user.uuid || socket.user.user_uuid;
    const role = socket.user.role;
    const businessId = socket.user.business_uuid || socket.user.business_id;
    const branchId = socket.user.branch_uuid || socket.user.branch_id;

    // Subscribe to targeted rooms
    if (userId) socket.join(`user:${userId}`);
    if (role) socket.join(`role:${role}`);
    if (businessId) socket.join(`business:${businessId}`);
    if (branchId) socket.join(`branch:${branchId}`);

    // Dedicated room for public customer display (paired token)
    if (role === 'CUSTOMER_DISPLAY' && branchId) {
      socket.join(`branch_customer_display:${branchId}`);
    }

    // Global broadcast channel for admins
    if (role && (role === 'SUPER_ADMIN' || role === 'ADMIN')) {
      socket.join('global:admins');
    }

    // Handle read receipt from client
    socket.on('notification:read', async (data) => {
      // In a real scenario, we might call the DB update here or delegate to a service
      // Example data: { notification_id: '123' }
      console.log(`[Socket] Notification read by ${userId}:`, data);
      // Optional: emit back to sync across multiple user tabs
      socket.to(`user:${userId}`).emit('notification:sync', { type: 'read', data });
    });

    socket.on('notification:bulk_read', async (data) => {
      // Example data: { notification_ids: ['123', '456'] }
      console.log(`[Socket] Bulk notifications read by ${userId}:`, data);
      socket.to(`user:${userId}`).emit('notification:sync', { type: 'bulk_read', data });
    });

    // Operator POS → customer display broadcast (non-blocking)
    socket.on('pos:customer_view:update', (payload) => {
      try {
        const payloadBranchId = payload?.branch_id || payload?.branch_uuid;
        const targetBranchId = branchId || payloadBranchId;
        if (!targetBranchId) return;
        const safePayload = payload ?? {};
        lastCustomerViewByBranch.set(targetBranchId, {
          payload: safePayload,
          updated_at: new Date().toISOString(),
        });
        io.to(`branch_customer_display:${targetBranchId}`).emit(
          'pos:customer_view:update',
          safePayload,
        );
      } catch (e) {
        // never throw
      }
    });

    // Customer display reconnect snapshot request
    socket.on('pos:customer_view:snapshot', () => {
      try {
        if (!branchId) return;
        const cached = lastCustomerViewByBranch.get(branchId);
        socket.emit('pos:customer_view:snapshot', cached?.payload ?? null);
      } catch (e) {
        // never throw
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket] User disconnected: ${socket.id}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error('Socket.io is not initialized!');
  }
  return io;
};

module.exports = { initSocket, getIO };
