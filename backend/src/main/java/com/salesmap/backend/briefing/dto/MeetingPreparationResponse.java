package com.salesmap.backend.briefing.dto;

import java.util.List;

/**
 * S-01 미팅 준비 브리핑 한 건. 모든 문장은 저장된 확정 회의록·할 일에서 그대로 가져오고 출처를 붙인다.
 * 기록이 없으면 빈 목록이나 null로 두고 화면이 "기록 없음 · 확인 필요"로 보여 준다.
 */
public record MeetingPreparationResponse(
        String taskId,
        String taskType,
        String content,
        String dueDate,
        String status,
        String evidence,
        // 이 할 일로 만든 일정의 시각 (KST). 일정이 없으면 null
        String meetingAt,
        boolean onCalendar,
        List<Counterpart> counterparts,
        Contacts contacts,
        List<Line> summary,
        List<Promise> openPromises,
        List<Question> questions,
        // 이 상대와 열려 있는 확정 할 일 수 (이 미팅 할 일은 뺀다)
        int openTaskCount,
        List<String> preparationItems
) {
    public record Counterpart(String personId, String name, String company, String title) {
    }

    /** 확정 회의록 기준 지난 접촉. lastAt은 시각이 있는 마지막 접촉. */
    public record Contacts(int meetings, int mails, String lastAt) {
    }

    /** 출처: 어느 회의록의 어떤 원문인지. */
    public record Source(String noteId, String occurredAt, boolean mail, String evidence) {
    }

    /** kind: DISCUSSION | REQUEST | CONCERN | STATUS */
    public record Line(String kind, String text, Source source) {
    }

    /** side: OURS | CUSTOMER, state: OPEN | OVERDUE | UNKNOWN(할 일로 이어지지 않아 이행 여부를 모름) */
    public record Promise(String side, String text, String dueDate, String state, String taskId, Source source) {
    }

    /** kind: NO_REPLY(고객 회신 확인) | CONCERN(우려 해소 확인) | MISSING(지난 회의록에 기록 없음) */
    public record Question(String kind, String text, Source source) {
    }
}
