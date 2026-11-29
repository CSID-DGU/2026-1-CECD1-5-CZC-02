package com.salesmap.backend.briefing.service;

import com.salesmap.backend.task.TaskDocument;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/** 할 일 종류별 준비 항목. 할 일에 적힌 준비물(prerequisites)이 있으면 그것만 쓴다. */
@Component
public class PreparationRules {
    public List<String> items(TaskDocument task) {
        List<String> result = new ArrayList<>();
        if (task.prerequisites() != null) {
            task.prerequisites().stream()
                    .filter(item -> item != null && !item.isBlank())
                    .map(String::trim)
                    .forEach(result::add);
        }
        if (result.isEmpty()) result.addAll(byType(task.taskType()));
        if (result.isEmpty()) result.add("할 일의 근거와 필요한 자료 확인");
        return List.copyOf(result);
    }

    private static List<String> byType(String taskType) {
        return switch (taskType) {
            case "MEETING_PREP" -> List.of(
                    "지난 미팅 요지와 미완료 약속 확인",
                    "참석자와 미팅 목적 확인",
                    "미팅에 필요한 자료 준비");
            case "VISIT_PREP" -> List.of(
                    "방문 장소와 이동 시간 확인",
                    "현장 점검 자료와 필요한 장비 준비",
                    "방문 중 확인할 질문 정리");
            case "CONTRACT_PREP" -> List.of(
                    "계약서 초안과 주요 조건 확인",
                    "필요 서류 목록 확인",
                    "이전 합의 내용과 변경 사항 대조");
            default -> List.of();
        };
    }
}
