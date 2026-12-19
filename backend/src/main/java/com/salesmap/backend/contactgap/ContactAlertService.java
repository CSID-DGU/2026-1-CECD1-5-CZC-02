package com.salesmap.backend.contactgap;

import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import com.salesmap.backend.global.util.BusinessDayCalculator;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 미팅 기록이 끊긴 고객을 사내 사람에게 메일로 알린다.
 * <p>
 * 이 앱에서 사람 확인 없이 나가는 유일한 메일이다 (D-036). 받는 사람은 담당자 본인의 로그인 주소와
 * 관리자가 설정에 등록한 주소뿐이고, 고객에게는 어떤 메일도 자동으로 보내지 않는다.
 * <ul>
 *   <li>하루 한 번, 받는 사람마다 한 통으로 묶는다. 주말·공휴일에는 보내지 않고 다음 영업일에 보낸다.</li>
 *   <li>같은 고객·단계는 받는 사람마다 한 번만 보낸다. 보낸 뒤에 기록하므로 실패하면 다음 번에 다시 시도한다.</li>
 * </ul>
 */
@Service
public class ContactAlertService {

    private static final Logger log = LoggerFactory.getLogger(ContactAlertService.class);

    private final UserRepository users;
    private final DemoWorkspaceRepository demoWorkspaces;
    private final ContactGapService gaps;
    private final ContactAlertSettingsRepository settingsRepository;
    private final ContactAlertDeliveryRepository deliveries;
    private final AlertMailSender mail;
    private final String appUrl;

    public ContactAlertService(UserRepository users, DemoWorkspaceRepository demoWorkspaces, ContactGapService gaps,
                               ContactAlertSettingsRepository settingsRepository, ContactAlertDeliveryRepository deliveries,
                               AlertMailSender mail, @Value("${app.public-url:}") String appUrl) {
        this.users = users;
        this.demoWorkspaces = demoWorkspaces;
        this.gaps = gaps;
        this.settingsRepository = settingsRepository;
        this.deliveries = deliveries;
        this.mail = mail;
        this.appUrl = appUrl.trim();
    }

    /** 지금 보낼 때인지 보고 보낸다. 서버가 꺼져 있던 날의 알림은 다시 켜진 영업일에 나간다. */
    public void runIfDue(LocalDateTime now) {
        ContactAlertSettings settings = gaps.settings();
        LocalDate today = now.toLocalDate();
        if (!settings.isMailEnabled() || !mail.configured()
                || now.toLocalTime().isBefore(LocalTime.parse(settings.getSendTime()))
                || !BusinessDayCalculator.isBusinessDay(today)) {
            return;
        }

        int sent = 0;
        List<String> failed = new ArrayList<>();
        for (Map.Entry<String, List<ContactAlertMail.Section>> entry : pending(settings, today).entrySet()) {
            try {
                send(entry.getKey(), entry.getValue(), settings, today);
                sent++;
            } catch (MailException exception) {
                // 주소·본문에는 고객 이름이 있으므로 로그에는 오류 종류만 남긴다
                log.warn("미접촉 알림 메일을 보내지 못했습니다. 다음 번에 다시 시도합니다. error={}", exception.getClass().getSimpleName());
                failed.add(entry.getKey());
            }
        }
        if (!failed.isEmpty()) {
            recordRun(now, "보냄 " + sent + "명, 실패 " + failed.size() + "명: " + String.join(", ", failed));
        } else if (sent > 0) {
            recordRun(now, sent + "명에게 보냈습니다.");
        }
    }

    /** 받는 사람별로 아직 알리지 않은 고객. 오늘 이미 한 통 받은 사람은 뺀다. */
    private Map<String, List<ContactAlertMail.Section>> pending(ContactAlertSettings settings, LocalDate today) {
        Map<String, List<ContactAlertMail.Section>> mails = new LinkedHashMap<>();
        for (User owner : users.findByStatusOrderByIdAsc(UserStatus.ACTIVE)) {
            if (demoWorkspaces.existsByDemoUserId(owner.getId())) {
                continue;
            }
            List<ContactGap> found = gaps.find(owner.getId(), today);
            String ownerAddress = normalize(owner.getEmail());
            addPending(mails, ownerAddress, owner.getName(), found, today);

            List<ContactGap> second = found.stream().filter(gap -> gap.stage() == ContactGapStage.SECOND).toList();
            settings.getSecondRecipients().stream()
                    .filter(address -> !address.equals(ownerAddress))
                    .forEach(address -> addPending(mails, address, owner.getName(), second, today));
        }
        return mails;
    }

    private void addPending(Map<String, List<ContactAlertMail.Section>> mails, String recipient, String ownerName,
                            List<ContactGap> found, LocalDate today) {
        if (found.isEmpty() || deliveries.existsByRecipientAndSentOn(recipient, today)) {
            return;
        }
        List<ContactAlertDelivery> delivered = deliveries.findByRecipientAndPersonIdIn(
                recipient, found.stream().map(ContactGap::personId).toList());
        List<ContactGap> fresh = found.stream()
                .filter(gap -> delivered.stream().noneMatch(delivery -> delivery.covers(gap)))
                .toList();
        if (!fresh.isEmpty()) {
            mails.computeIfAbsent(recipient, key -> new ArrayList<>()).add(new ContactAlertMail.Section(ownerName, fresh));
        }
    }

    private void send(String recipient, List<ContactAlertMail.Section> sections, ContactAlertSettings settings, LocalDate today) {
        mail.send(recipient, ContactAlertMail.subject(sections),
                ContactAlertMail.body(sections, settings.getFirstMonths(), settings.getSecondMonths(), appUrl));
        deliveries.saveAll(sections.stream().flatMap(section -> section.gaps().stream())
                .map(gap -> new ContactAlertDelivery(gap, recipient, today))
                .toList());
    }

    /** 관리자 본인 주소로 설정 확인용 메일을 보낸다. 고객 정보는 넣지 않는다. */
    public void sendTest(String adminEmail) {
        if (!mail.configured()) {
            throw new IllegalArgumentException("메일 서버 설정이 없습니다. 설정 파일(.env)의 MAIL_HOST 등을 채우고 서버를 다시 시작하세요.");
        }
        try {
            mail.send(adminEmail, "[SalesBreeze] 알림 메일 시험 발송", "이 메일이 보이면 알림 메일 설정이 끝난 것입니다.\n");
        } catch (MailException exception) {
            log.warn("시험 메일을 보내지 못했습니다.", exception);
            throw new IllegalArgumentException("메일을 보내지 못했습니다. 메일 서버 주소·포트·계정을 확인하세요. 자세한 내용은 서버 로그에 있습니다.");
        }
    }

    private void recordRun(LocalDateTime now, String result) {
        // 보내는 동안 관리자가 설정을 바꿨을 수 있으므로 다시 읽어 결과만 적는다
        settingsRepository.findById(ContactAlertSettings.ONLY_ID).ifPresent(latest -> {
            latest.recordRun(now, result);
            settingsRepository.save(latest);
        });
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
