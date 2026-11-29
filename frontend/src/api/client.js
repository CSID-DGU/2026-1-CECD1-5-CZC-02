import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8080',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const accessToken = localStorage.getItem('accessToken');

  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

/** 로그인이 만료되면(401) 화면마다 오류를 띄우지 않고 로그인 화면으로 보낸다. 로그인·가입 요청의 401은 그대로 알린다. */
export function isExpiredLogin(error) {
  return error?.response?.status === 401 && !/^\/api\/auth\/(login|signup)/.test(error.config?.url || '');
}

api.interceptors.response.use((response) => response, (error) => {
  if (isExpiredLogin(error) && localStorage.getItem('accessToken')) {
    localStorage.removeItem('accessToken');
    sessionStorage.setItem('loginNotice', '로그인이 만료됐어요. 다시 로그인해 주세요.');
    window.location.assign('/login');
  }
  return Promise.reject(error);
});
