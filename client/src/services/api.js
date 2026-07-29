import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "/api";
let accessToken = sessionStorage.getItem("connecthub_access_token");
let refreshPromise = null;

export const setAccessToken = (token) => {
  accessToken = token || null;
  if (token) sessionStorage.setItem("connecthub_access_token", token);
  else sessionStorage.removeItem("connecthub_access_token");
};

export const getAccessToken = () => accessToken;

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 20_000,
});

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const isAuthRequest = original?.url?.includes("/auth/login") || original?.url?.includes("/auth/refresh");
    if (error.response?.status !== 401 || original?._retried || isAuthRequest) {
      return Promise.reject(error);
    }
    original._retried = true;
    try {
      refreshPromise ??= axios
        .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
        .finally(() => {
          refreshPromise = null;
        });
      const response = await refreshPromise;
      setAccessToken(response.data.data.accessToken);
      original.headers.Authorization = `Bearer ${response.data.data.accessToken}`;
      return api(original);
    } catch (refreshError) {
      setAccessToken(null);
      window.dispatchEvent(new Event("connecthub:session-expired"));
      return Promise.reject(refreshError);
    }
  },
);

export const apiMessage = (error, fallback = "Đã xảy ra lỗi") =>
  error?.response?.data?.message || error?.message || fallback;

