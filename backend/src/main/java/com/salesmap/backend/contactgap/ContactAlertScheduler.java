package com.salesmap.backend.contactgap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.ZoneId;

/** 10분마다 보낼 때가 됐는지만 확인한다. 하루 한 번·중복 방지는 ContactAlertService가 정한다. */
@Component
public class ContactAlertScheduler {

    private static final Logger log = LoggerFactory.getLogger(ContactAlertScheduler.class);

    private final ContactAlertService alerts;

    public ContactAlertScheduler(ContactAlertService alerts) {
        this.alerts = alerts;
    }

    @Scheduled(initialDelayString = "${alert.check-initial-delay-ms:60000}", fixedDelayString = "${alert.check-interval-ms:600000}")
    public void run() {
        try {
            alerts.runIfDue(LocalDateTime.now(ZoneId.of("Asia/Seoul")));
        } catch (RuntimeException exception) {
            log.error("미접촉 알림 확인에 실패했습니다. 다음 번에 다시 시도합니다.", exception);
        }
    }
}
