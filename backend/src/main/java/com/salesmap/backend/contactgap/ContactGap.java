package com.salesmap.backend.contactgap;

import java.time.LocalDate;

/**
 * 미팅 기록이 끊긴 고객 한 명.
 *
 * @param lastMetOn 마지막으로 확정한 회의록의 미팅일. 한 번도 없으면 null
 * @param baseDate  기간을 세기 시작한 날 = lastMetOn, 없으면 대장에 등록한 날
 */
public record ContactGap(
        String personId, String name, String company, String title,
        LocalDate lastMetOn, LocalDate baseDate, long daysSince, ContactGapStage stage
) {
}
