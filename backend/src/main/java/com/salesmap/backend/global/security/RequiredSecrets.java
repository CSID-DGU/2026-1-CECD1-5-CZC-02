package com.salesmap.backend.global.security;

import java.util.Set;

/** 설치한 곳마다 달라야 하는 비밀 값 검사. 비었거나 공개된 예시 값이면 서버를 띄우지 않는다. */
public final class RequiredSecrets {

    private static final int MIN_LENGTH = 32;
    // 예전 버전이 코드에 넣어 둔 값. 공개 저장소에 있으므로 쓰면 누구나 로그인 토큰을 만들 수 있다
    private static final Set<String> PUBLIC_VALUES = Set.of("dev-salesmap-jwt-secret-key-change-me-please-keep-it-long");

    private RequiredSecrets() {
    }

    public static String check(String name, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(name + " 값이 없습니다. 32자 이상의 임의 문자열을 설정하세요 (start.ps1을 쓰면 자동으로 만들어집니다).");
        }
        if (value.length() < MIN_LENGTH || PUBLIC_VALUES.contains(value)) {
            throw new IllegalStateException(name + " 값이 너무 짧거나 공개된 예시 값입니다. 32자 이상의 임의 문자열로 바꾸세요.");
        }
        return value;
    }
}
