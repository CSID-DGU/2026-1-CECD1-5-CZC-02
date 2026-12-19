import { api } from './client';

/** 로그인 화면에 무엇을 보여 줄지: { firstAdmin, signupAllowed, demoAvailable } */
export async function getAuthOptions() {
  const response = await api.get('/api/auth/options');

  return response.data.data;
}

export async function getMe() {
  const response = await api.get('/api/auth/me');

  return response.data.data;
}

/** 비밀번호를 바꾸면 이전 로그인이 모두 끊기므로 새로 받은 토큰으로 이어 쓴다. */
export async function changePassword(currentPassword, newPassword) {
  const response = await api.put('/api/auth/password', { currentPassword, newPassword });
  localStorage.setItem('accessToken', response.data.data.accessToken);

  return response.data.data.user;
}
