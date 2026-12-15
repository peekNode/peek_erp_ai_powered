const { Server } = require('socket.io');

let io;

module.exports = {
  /**
   * Initialize the Socket.io server and attach it to the HTTP server.
   * @param {http.Server} server - The HTTP server instance.
   * @returns {Server} - The initialized io instance.
   */
  init: (server) => {
    io = new Server(server, {
      cors: {
        origin: '*', // Adjust this for production security
        methods: ['GET', 'POST'],
      },
    });
    return io;
  },

  /**
   * Retrieves the initialized socket.io instance.
   * Throws an error if called before initialization.
   * @returns {Server}
   */
  getIO: () => {
    if (!io) {
      throw new Error('Socket.io is not initialized!');
    }
    return io;
  },
};
