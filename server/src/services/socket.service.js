let ioInstance;

export const setSocketIo = (io) => {
  ioInstance = io;
};

export const getSocketIo = () => ioInstance;

export const emitToConversation = (conversationId, event, payload) =>
  ioInstance?.to(`conversation:${conversationId}`).emit(event, payload);

