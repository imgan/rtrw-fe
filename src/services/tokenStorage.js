// Token selalu di localStorage agar ikut ke tab baru (mis. dari "Lihat Beranda Publik").
// "Ingat sesi" menentukan masa berlaku token di server (8 jam atau 30 hari), bukan tempat simpannya.
const KEY = 'wh_token';

function safe(fn, fallback = null) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export const tokenStorage = {
  get: () => safe(() => localStorage.getItem(KEY) || sessionStorage.getItem(KEY)),
  isRemembered() {
    return safe(() => JSON.parse(atob(this.get().split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).rem === true, false);
  },
  set(token) {
    this.clear();
    safe(() => localStorage.setItem(KEY, token));
  },
  clear() {
    safe(() => localStorage.removeItem(KEY));
    safe(() => sessionStorage.removeItem(KEY));
  },
};
