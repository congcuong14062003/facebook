import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getAccessToken, setAccessToken } from "../services/api";
import { connectSocket, disconnectSocket } from "../services/socket";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      if (!getAccessToken()) {
        const refresh = await api.post("/auth/refresh");
        setAccessToken(refresh.data.data.accessToken);
      }
      const response = await api.get("/auth/me");
      setUser(response.data.data);
      connectSocket();
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
    const expired = () => {
      setUser(null);
      disconnectSocket();
    };
    window.addEventListener("connecthub:session-expired", expired);
    return () => window.removeEventListener("connecthub:session-expired", expired);
  }, [loadMe]);

  const login = useCallback(async (values) => {
    const response = await api.post("/auth/login", values);
    setAccessToken(response.data.data.accessToken);
    setUser(response.data.data.user);
    connectSocket();
    return response.data;
  }, []);

  const register = useCallback(async (values) => {
    const response = await api.post("/auth/register", values);
    setAccessToken(response.data.data.accessToken);
    setUser(response.data.data.user);
    connectSocket();
    return response.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setAccessToken(null);
      setUser(null);
      disconnectSocket();
    }
  }, []);

  const value = useMemo(
    () => ({ user, setUser, loading, login, register, logout, refreshUser: loadMe }),
    [user, loading, login, register, logout, loadMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

