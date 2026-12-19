package com.salesmap.backend.auth.dto;

/**
 * @param firstAdmin    계정이 하나도 없어 지금 가입하면 관리자가 되는 상태
 * @param signupAllowed 가입 버튼을 보여 줄지
 * @param demoAvailable 개발자용 데모 데이터 모드를 쓸 수 있는지 (DEMO_MODE=true)
 */
public record AuthOptionsResponse(boolean firstAdmin, boolean signupAllowed, boolean demoAvailable) {
}
