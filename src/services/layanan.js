import api from './api';

const resource = (path) => ({
  list: (params) => api.get(path, { params }).then((r) => r.data),
  mine: (params) => api.get(`${path}/mine`, { params }).then((r) => r.data),
  create: (payload) => api.post(path, payload).then((r) => r.data),
  update: (id, payload) => api.put(`${path}/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`${path}/${id}`).then((r) => r.data),
});

export const projectsApi = resource('/services/projects');
export const paymentsApi = resource('/services/payments');
export const lettersApi = {
  ...resource('/services/letters'),
  acc: (id) => api.post(`/services/letters/${id}/acc`).then((r) => r.data),
  reject: (id, alasan) => api.post(`/services/letters/${id}/reject`, { alasan }).then((r) => r.data),
};
export const letterTypesApi = {
  ...resource('/services/letter-types'),
  options: () => api.get('/services/letter-types/options').then((r) => r.data.data),
  roles: () => api.get('/services/letter-types/roles').then((r) => r.data.data),
};
export const rondaApi = {
  list: () => api.get('/services/ronda').then((r) => r.data.data),
  detail: (id) => api.get(`/services/ronda/${id}`).then((r) => r.data.data),
  candidates: () => api.get('/services/ronda/candidates').then((r) => r.data.data),
  create: (payload) => api.post('/services/ronda', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/services/ronda/${id}`, payload).then((r) => r.data),
  shuffle: (id) => api.post(`/services/ronda/${id}/acak`).then((r) => r.data),
  setNight: (id, tanggal, petugas) => api.put(`/services/ronda/${id}/malam/${tanggal}`, { petugas }).then((r) => r.data),
  remove: (id) => api.delete(`/services/ronda/${id}`).then((r) => r.data),
};
export const wargaOptions = (search) =>
  api.get('/services/warga-options', { params: { search } }).then((r) => r.data.data);
export const siteProfile = () => api.get('/public/home').then((r) => r.data.data.settings.site);

export const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
