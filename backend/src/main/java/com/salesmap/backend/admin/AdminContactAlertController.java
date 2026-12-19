package com.salesmap.backend.admin;

import com.salesmap.backend.contactgap.AlertMailSender;
import com.salesmap.backend.contactgap.ContactAlertService;
import com.salesmap.backend.contactgap.ContactAlertSettings;
import com.salesmap.backend.contactgap.ContactAlertSettingsService;
import com.salesmap.backend.contactgap.ContactGapService;
import com.salesmap.backend.global.response.ApiResponse;
import com.salesmap.backend.global.security.CustomUserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;

/** 미접촉 알림 설정. 관리자만 쓸 수 있다 (SecurityConfig의 /api/admin/**). */
@RestController
@RequestMapping("/api/admin/contact-alerts")
public class AdminContactAlertController {

    private final ContactGapService gaps;
    private final ContactAlertSettingsService settings;
    private final ContactAlertService alerts;
    private final AlertMailSender mail;

    public AdminContactAlertController(ContactGapService gaps, ContactAlertSettingsService settings,
                                       ContactAlertService alerts, AlertMailSender mail) {
        this.gaps = gaps;
        this.settings = settings;
        this.alerts = alerts;
        this.mail = mail;
    }

    public record SettingsResponse(
            boolean mailConfigured, boolean mailEnabled, int firstMonths, int secondMonths, String sendTime,
            List<String> secondRecipients, LocalDateTime updatedAt, LocalDateTime lastRunAt, String lastRunResult
    ) {
    }

    @GetMapping
    public ApiResponse<SettingsResponse> get() {
        return ApiResponse.success(response(gaps.settings()));
    }

    @PutMapping
    public ApiResponse<SettingsResponse> update(@RequestBody ContactAlertSettingsService.Values values,
                                                @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ApiResponse.success("알림 설정을 저장했습니다.", response(settings.update(values, principal.getOwnerUserId())));
    }

    @PostMapping("/test-mail")
    public ApiResponse<Void> sendTestMail(@AuthenticationPrincipal CustomUserPrincipal principal) {
        alerts.sendTest(principal.getUsername());
        return ApiResponse.success("시험 메일을 보냈습니다.", null);
    }

    private SettingsResponse response(ContactAlertSettings value) {
        return new SettingsResponse(mail.configured(), value.isMailEnabled(), value.getFirstMonths(), value.getSecondMonths(),
                value.getSendTime(), value.getSecondRecipients(), value.getUpdatedAt(), value.getLastRunAt(), value.getLastRunResult());
    }
}
