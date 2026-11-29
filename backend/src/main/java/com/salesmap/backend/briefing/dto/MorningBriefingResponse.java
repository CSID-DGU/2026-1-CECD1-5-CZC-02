package com.salesmap.backend.briefing.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record MorningBriefingResponse(
        LocalDate briefingDate,
        LocalDateTime generatedAt,
        boolean bundled,
        List<BriefingItem> items
) {
    public record BriefingItem(
            String taskId,
            String taskType,
            String content,
            String dueDate,
            String evidence,
            List<String> preparationItems,
            String noteId,
            String counterpartPersonId,
            // 인물 대장의 이름. 연결되지 않았거나 찾을 수 없으면 null
            String counterpartName,
            // 이 할 일로 만든 일정의 시각. 일정이 없으면 null
            String meetingAt,
            // 구글 캘린더에 올라갔는지. 앱에만 저장된 일정이면 false
            boolean onCalendar,
            // 지난 기록을 모아 볼 미팅성 할 일인지 (미팅·방문·만료 면담)
            boolean meeting
    ) {
    }
}
