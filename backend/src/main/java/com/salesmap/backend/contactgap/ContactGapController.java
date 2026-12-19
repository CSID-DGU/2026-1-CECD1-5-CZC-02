package com.salesmap.backend.contactgap;

import com.salesmap.backend.global.response.ApiResponse;
import com.salesmap.backend.global.security.CustomUserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/** 미팅 기록이 끊긴 내 고객. 메일 설정과 상관없이 앱 안에서 항상 볼 수 있다. */
@RestController
@RequestMapping("/api/contact-gaps")
public class ContactGapController {

    private final ContactGapService gaps;

    public ContactGapController(ContactGapService gaps) {
        this.gaps = gaps;
    }

    public record ContactGapsResponse(int firstMonths, int secondMonths, List<ContactGap> items) {
    }

    @GetMapping
    public ApiResponse<ContactGapsResponse> list(@AuthenticationPrincipal CustomUserPrincipal principal) {
        ContactAlertSettings settings = gaps.settings();
        return ApiResponse.success(new ContactGapsResponse(settings.getFirstMonths(), settings.getSecondMonths(),
                gaps.find(principal.getUserId(), LocalDate.now(ZoneId.of("Asia/Seoul")))));
    }
}
