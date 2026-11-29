import { api } from './client';

export async function getTodayBriefing(date) {
  const response = await api.get('/api/briefings/today', { params: { date } });
  return response.data.data;
}

export async function getPreparationBriefing(date) {
  const response = await api.get('/api/briefings/preparation', { params: { date } });
  return response.data.data;
}

export async function getConfirmedTasks(date) {
  const response = await api.get('/api/briefings/confirmed-tasks', { params: { date } });
  return response.data.data;
}

export async function registerTaskOnCalendar(taskId, scheduleDateTime) {
  const response = await api.post('/api/briefings/calendar-registration', {
    taskId,
    scheduleDateTime,
  });
  return response.data.data;
}

/** S-01 미팅 하나의 준비 브리핑 (지난 요지·남은 약속·물어볼 것) */
export async function getMeetingPreparation(taskId) {
  const response = await api.get(`/api/briefings/preparation/${encodeURIComponent(taskId)}`);
  return response.data.data;
}
