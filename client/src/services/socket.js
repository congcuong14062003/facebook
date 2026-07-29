import { io } from "socket.io-client";
import { getAccessToken } from "./api";

let socket;

const getSocketUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (import.meta.env.VITE_API_URL?.startsWith("http")) {
    return new URL(import.meta.env.VITE_API_URL).origin;
  }
  return window.location.origin;
};

export const getSocket = () => {
  if (!socket) {
    socket = io(getSocketUrl(), {
      autoConnect: false,
      auth: (callback) => callback({ token: getAccessToken() }),
      transports: ["websocket", "polling"],
    });
  }
  return socket;
};

export const connectSocket = () => {
  const instance = getSocket();
  instance.auth = { token: getAccessToken() };
  if (!instance.connected) instance.connect();
  return instance;
};

export const disconnectSocket = () => {
  socket?.disconnect();
};
