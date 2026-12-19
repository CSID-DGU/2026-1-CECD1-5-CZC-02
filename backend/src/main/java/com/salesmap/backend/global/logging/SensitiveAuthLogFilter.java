package com.salesmap.backend.global.logging;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.turbo.TurboFilter;
import ch.qos.logback.core.spi.FilterReply;
import org.slf4j.Marker;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;

/**
 * 인증 본문·검증 실패의 rejectedValue를 Spring 웹 진단 로그에 남기지 않는다.
 * Hibernate가 DB 오류 메시지째 찍는 입력값도 막는다. 오류 번호(WARN 줄)는 그대로 남는다.
 */
public final class SensitiveAuthLogFilter extends TurboFilter {
    private static final String HIBERNATE_SQL_ERRORS = "org.hibernate.engine.jdbc.spi.SqlExceptionHelper";

    @Override
    public FilterReply decide(Marker marker, Logger logger, Level level, String format,
                              Object[] params, Throwable throwable) {
        if (HIBERNATE_SQL_ERRORS.equals(logger.getName()) && level != Level.WARN) {
            return FilterReply.DENY;
        }
        if (!logger.getName().startsWith("org.springframework.web.")) {
            return FilterReply.NEUTRAL;
        }
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            return FilterReply.NEUTRAL;
        }
        var request = attributes.getRequest();
        String path;
        try {
            // "/api/%61uth"처럼 인코딩된 주소도 같은 요청이다
            path = UriUtils.decode(request.getRequestURI().substring(request.getContextPath().length()), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException malformed) {
            return FilterReply.DENY;
        }
        if (path.equals("/api/auth") || path.startsWith("/api/auth/") || path.startsWith("/api/admin/")) {
            return FilterReply.DENY;
        }
        return FilterReply.NEUTRAL;
    }
}
