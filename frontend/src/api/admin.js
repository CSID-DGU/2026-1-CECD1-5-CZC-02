import { api } from './client';

export async function listUsers() {
  const response = await api.get('/api/admin/users');

  return response.data.data;
}

/** 계정을 만들고 임시 비밀번호를 받는다. 임시 비밀번호는 이때 한 번만 볼 수 있다. */
export async function createUser({ email, name, admin }) {
  const response = await api.post('/api/admin/users', { email, name, admin });

  return response.data.data;
}

export async function changeUserAccess(id, { admin, active }) {
  const response = await api.put(`/api/admin/users/${id}/access`, { admin, active });

  return response.data.data;
}

export async function resetUserPassword(id) {
  const response = await api.post(`/api/admin/users/${id}/password-reset`);

  return response.data.data;
}

export async function getContactAlertSettings() {
  const response = await api.get('/api/admin/contact-alerts');

  return response.data.data;
}

export async function updateContactAlertSettings(values) {
  const response = await api.put('/api/admin/contact-alerts', values);

  return response.data.data;
}

export async function sendTestMail() {
  await api.post('/api/admin/contact-alerts/test-mail');
}
