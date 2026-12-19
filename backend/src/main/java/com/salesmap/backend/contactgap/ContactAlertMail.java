package com.salesmap.backend.contactgap;

import java.util.List;

/** 알림 메일 문구. 받는 사람마다 하루 한 통으로 묶는다. */
final class ContactAlertMail {

    private ContactAlertMail() {
    }

    /** 담당자 한 명의 고객 목록 */
    record Section(String ownerName, List<ContactGap> gaps) {
    }

    static String subject(List<Section> sections) {
        return "[SalesBreeze] 미팅 기록이 끊긴 고객 " + sections.stream().mapToInt(section -> section.gaps().size()).sum() + "명";
    }

    static String body(List<Section> sections, int firstMonths, int secondMonths, String appUrl) {
        StringBuilder body = new StringBuilder("확정한 회의록을 기준으로 한동안 만난 기록이 없는 고객입니다.\n");
        for (ContactGapStage stage : List.of(ContactGapStage.SECOND, ContactGapStage.FIRST)) {
            if (sections.stream().flatMap(section -> section.gaps().stream()).noneMatch(gap -> gap.stage() == stage)) {
                continue;
            }
            body.append("\n■ ").append(stage == ContactGapStage.SECOND ? secondMonths : firstMonths).append("개월 이상\n");
            for (Section section : sections) {
                section.gaps().stream().filter(gap -> gap.stage() == stage)
                        .forEach(gap -> body.append("- ").append(line(gap, section.ownerName())).append('\n'));
            }
        }
        if (!appUrl.isBlank()) {
            body.append("\nSalesBreeze 열기: ").append(appUrl).append('\n');
        }
        return body.append("\n같은 고객은 단계마다 한 번만 알립니다. 새 회의록을 확정하면 처음부터 다시 셉니다.\n"
                + "알림 기간과 받는 사람은 SalesBreeze 관리자 화면에서 바꿀 수 있습니다.\n").toString();
    }

    private static String line(ContactGap gap, String ownerName) {
        StringBuilder line = new StringBuilder(gap.name() == null ? "이름 미확인" : gap.name());
        if (gap.title() != null && !gap.title().isBlank()) {
            line.append(' ').append(gap.title());
        }
        if (gap.company() != null && !gap.company().isBlank()) {
            line.append(" (").append(gap.company()).append(')');
        }
        line.append(" · 담당 ").append(ownerName).append(" · ");
        return gap.lastMetOn() == null
                ? line.append("미팅 기록 없음 (").append(gap.baseDate()).append(" 등록)").toString()
                : line.append("마지막 미팅 ").append(gap.lastMetOn()).append(" (").append(gap.daysSince()).append("일 전)").toString();
    }
}
