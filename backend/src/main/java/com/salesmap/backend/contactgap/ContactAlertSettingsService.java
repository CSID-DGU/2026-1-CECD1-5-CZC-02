package com.salesmap.backend.contactgap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** 관리자가 미접촉 알림의 기간·시각·받는 사람을 정한다. */
@Service
public class ContactAlertSettingsService {

    private static final int MAX_MONTHS = 24;
    private static final int MAX_RECIPIENTS = 10;
    private static final int MAX_ADDRESS_LENGTH = 190;
    private static final Pattern TIME = Pattern.compile("([01][0-9]|2[0-3]):[0-5][0-9]");
    private static final Pattern EMAIL = Pattern.compile("[^\\s@,;<>\"]{1,64}@[^\\s@,;<>\"]+\\.[^\\s@,;<>\"]+");

    private final ContactAlertSettingsRepository repository;

    public ContactAlertSettingsService(ContactAlertSettingsRepository repository) {
        this.repository = repository;
    }

    public record Values(boolean mailEnabled, int firstMonths, int secondMonths, String sendTime, List<String> secondRecipients) {
    }

    @Transactional
    public ContactAlertSettings update(Values values, Long adminId) {
        if (values.firstMonths() < 1 || values.secondMonths() > MAX_MONTHS || values.firstMonths() >= values.secondMonths()) {
            throw new IllegalArgumentException("기간은 1~" + MAX_MONTHS + "개월이고, 두 번째 기간이 첫 번째보다 길어야 합니다.");
        }
        if (values.sendTime() == null || !TIME.matcher(values.sendTime()).matches()) {
            throw new IllegalArgumentException("보내는 시각은 09:00처럼 적어 주세요.");
        }
        List<String> recipients = values.secondRecipients() == null ? List.of() : values.secondRecipients().stream()
                .filter(address -> address != null && !address.isBlank())
                .map(address -> address.trim().toLowerCase(Locale.ROOT))
                .distinct()
                .toList();
        if (recipients.size() > MAX_RECIPIENTS) {
            throw new IllegalArgumentException("받는 사람은 " + MAX_RECIPIENTS + "명까지 등록할 수 있습니다.");
        }
        for (String address : recipients) {
            if (address.length() > MAX_ADDRESS_LENGTH || !EMAIL.matcher(address).matches()) {
                throw new IllegalArgumentException("메일 주소 형식이 올바르지 않습니다: " + address);
            }
        }

        ContactAlertSettings settings = repository.findById(ContactAlertSettings.ONLY_ID)
                .orElseGet(ContactAlertSettings::defaults);
        settings.change(values.mailEnabled(), values.firstMonths(), values.secondMonths(), values.sendTime(), recipients,
                adminId, LocalDateTime.now(ZoneId.of("Asia/Seoul")));
        return repository.save(settings);
    }
}
