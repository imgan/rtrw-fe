import { defineStore } from 'pinia';
import api from '@/services/api';
import { tokenStorage } from '@/services/tokenStorage';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: tokenStorage.get(),
    user: null,
  }),
  getters: {
    isAuthenticated: (s) => Boolean(s.token),
    permissions: (s) => s.user?.permissions || [],
    // Punya minimal satu hak akses CMS = pengurus.
    isStaff() {
      return this.permissions.length > 0;
    },
    isAdmin() {
      return this.permissions.includes('*');
    },
    /** 'pin' | 'password' bila kredensial sementara wajib diganti untuk portal yang sedang dipakai. */
    mustChange: (s) => s.user?.must_change || null,
  },
  actions: {
    can(...keys) {
      return this.isAdmin || keys.some((k) => this.permissions.includes(k));
    },
    /** payload: { portal: 'pengurus', username, password } | { portal: 'warga', identifier, pin } + remember */
    async login(payload) {
      const { data } = await api.post('/auth/login', payload);
      tokenStorage.set(data.token, payload.remember);
      this.token = data.token;
      this.user = data.user;
      return data;
    },
    async fetchMe() {
      const { data } = await api.get('/auth/me');
      this.user = data.user;
      return data.user;
    },
    /** Ganti PIN/password; server membatalkan sesi lain dan mengirim token baru untuk sesi ini. */
    async changeCredential(kind, payload) {
      const remember = tokenStorage.isRemembered();
      const { data } = await api.put(kind === 'pin' ? '/auth/change-pin' : '/auth/change-password', { ...payload, remember });
      tokenStorage.set(data.token, remember);
      this.token = data.token;
      this.user = data.user;
      return data;
    },
    logout() {
      tokenStorage.clear();
      this.token = null;
      this.user = null;
    },
  },
});
