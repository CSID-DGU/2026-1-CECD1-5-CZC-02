package com.salesmap.backend.contactgap;

/** 미팅 기록이 끊긴 정도. 기간은 관리자 설정을 따른다 (기본 1개월·3개월). */
public enum ContactGapStage {
    /** 담당자에게 알린다 */
    FIRST,
    /** 담당자와 관리자가 등록한 사람(예: 대표·본부장)에게 알린다 */
    SECOND
}
