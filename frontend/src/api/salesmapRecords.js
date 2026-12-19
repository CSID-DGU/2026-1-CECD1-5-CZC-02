import { api } from './client';

// 승인한 메일 분석을 일정으로 등록·변경·삭제한 기록
export async function getSalesmapRecordsByAnalysis(analysisId) {
  const response = await api.get(`/api/salesmap/analysis/${analysisId}`);

  return response.data.data;
}

export async function registerSalesmapRecord(payload) {
  const response = await api.post('/api/salesmap/register', payload);

  return response.data.data;
}
