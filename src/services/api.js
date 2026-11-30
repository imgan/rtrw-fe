import axios from 'axios';
import { tokenStorage } from './tokenStorage';

// VITE_API_URL boleh ditulis dengan atau tanpa akhiran /api (mis. https://be.domain.id atau https://be.domain.id/api).
const RAW_API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const API_URL = RAW_API_URL.endsWith('/api') ? RAW_API_URL : `${RAW_API_URL}/api`;

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
});

const BACKEND_ORIGIN = API_URL.replace(/\/api\/?$/, '');

/**
 * Berkas unggahan dilayani backend; aset /images milik frontend tetap relatif.
 * Selain path internal dan URL https, nilai ditolak (mis. javascript:) agar aman dipakai di href/src.
 */
export function assetUrl(path) {
  if (!path) return '';
  if (path.startsWith('/uploads/')) return `${BACKEND_ORIGIN}${path}`;
  if (/^\/(?![\/\\])/.test(path) || /^https:\/\//.test(path)) return path;
  return '';
}

api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const isLogin = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isLogin && tokenStorage.get()) {
      tokenStorage.clear();
      window.location.href = '/login?expired=1';
    }
    // Kredensial sementara belum diganti: arahkan ke halaman akun.
    if (error.response?.data?.reason === 'MUST_CHANGE_CREDENTIAL' && window.location.pathname !== '/cms/akun') {
      window.location.href = '/cms/akun';
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (error) =>
  error.response?.data?.message || (error.request ? 'Server tidak dapat dihubungi' : error.message);

export const fieldErrors = (error) => error.response?.data?.errors || {};

export default api;
