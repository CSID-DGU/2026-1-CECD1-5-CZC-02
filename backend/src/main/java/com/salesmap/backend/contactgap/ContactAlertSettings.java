package com.salesmap.backend.contactgap;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.List;

/** 미접촉 알림 설정. 회사 전체에 하나뿐이라 행도 하나(id=1)만 둔다. */
@Entity
@Table(name = "contact_alert_settings")
public class ContactAlertSettings {

    static final Long ONLY_ID = 1L;
    private static final int MAX_RESULT_LENGTH = 500;

    @Id
    private Long id = ONLY_ID;

    @Column(name = "mail_enabled", nullable = false)
    private boolean mailEnabled;

    @Column(name = "first_months", nullable = false)
    private int firstMonths = 1;

    @Column(name = "second_months", nullable = false)
    private int secondMonths = 3;

    // 이 시각(KST)이 지난 뒤 하루 한 번 보낸다
    @Column(name = "send_time", nullable = false, length = 5)
    private String sendTime = "09:00";

    // 2단계를 함께 받는 사람의 메일 주소. 줄바꿈으로 나눈다
    @Column(name = "second_recipients", nullable = false, length = 2000)
    private String secondRecipients = "";

    // 누가 언제 바꿨는지 (고객 정보가 나가는 주소라 남긴다)
    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // 마지막 발송 시도 결과. 관리자 화면에서 본다
    @Column(name = "last_run_at")
    private LocalDateTime lastRunAt;

    @Column(name = "last_run_result", length = MAX_RESULT_LENGTH)
    private String lastRunResult;

    protected ContactAlertSettings() {
    }

    static ContactAlertSettings defaults() {
        return new ContactAlertSettings();
    }

    void change(boolean mailEnabled, int firstMonths, int secondMonths, String sendTime,
                List<String> secondRecipients, Long updatedBy, LocalDateTime updatedAt) {
        this.mailEnabled = mailEnabled;
        this.firstMonths = firstMonths;
        this.secondMonths = secondMonths;
        this.sendTime = sendTime;
        this.secondRecipients = String.join("\n", secondRecipients);
        this.updatedBy = updatedBy;
        this.updatedAt = updatedAt;
    }

    void recordRun(LocalDateTime at, String result) {
        this.lastRunAt = at;
        this.lastRunResult = result.length() > MAX_RESULT_LENGTH ? result.substring(0, MAX_RESULT_LENGTH) : result;
    }

    public boolean isMailEnabled() {
        return mailEnabled;
    }

    public int getFirstMonths() {
        return firstMonths;
    }

    public int getSecondMonths() {
        return secondMonths;
    }

    public String getSendTime() {
        return sendTime;
    }

    public List<String> getSecondRecipients() {
        return secondRecipients.isBlank() ? List.of() : List.of(secondRecipients.split("\n"));
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public LocalDateTime getLastRunAt() {
        return lastRunAt;
    }

    public String getLastRunResult() {
        return lastRunResult;
    }
}
