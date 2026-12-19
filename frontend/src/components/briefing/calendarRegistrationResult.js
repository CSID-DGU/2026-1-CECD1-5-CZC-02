// 응답에 Google 이벤트 ID가 있을 때만 Google에 올라갔다고 말한다. Google을 쓰지 않으면 앱 일정이 정상 결과다.
export function calendarRegistrationResult(schedule) {
  const time = String(schedule?.scheduleDateTime || '').slice(0, 16).replace('T', ' ');
  if (schedule?.googleCalendarEventId) {
    return {
      registered: true,
      message: time ? `캘린더에 등록되어 있습니다. 일시: ${time}` : '캘린더에 등록되어 있습니다.',
    };
  }
  return {
    registered: false,
    message: `${time ? `${time} 앱 일정에 등록했어요.` : '앱 일정에 등록했어요.'} Google 캘린더에는 올라가지 않았어요. 함께 쓰려면 설정에서 연결 상태를 확인해 주세요.`,
  };
}
