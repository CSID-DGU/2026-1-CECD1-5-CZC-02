import { api } from './client';

/** 확정한 회의록 기준으로 한동안 만난 기록이 없는 내 고객: { firstMonths, secondMonths, items } */
export async function getContactGaps() {
  const response = await api.get('/api/contact-gaps');

  return response.data.data;
}
