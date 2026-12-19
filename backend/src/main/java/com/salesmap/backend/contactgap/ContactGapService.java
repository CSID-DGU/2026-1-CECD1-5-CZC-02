package com.salesmap.backend.contactgap;

import com.salesmap.backend.person.PersonHistoryService;
import com.salesmap.backend.person.PersonService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * 미팅 기록이 끊긴 고객 찾기. 날짜 규칙으로만 정하고 LLM은 쓰지 않는다.
 * 마지막으로 확정한 회의록의 미팅일부터 세고, 회의록이 한 번도 없으면 대장에 등록한 날부터 센다.
 */
@Service
public class ContactGapService {

    private final PersonService people;
    private final PersonHistoryService history;
    private final ContactAlertSettingsRepository settings;

    public ContactGapService(PersonService people, PersonHistoryService history, ContactAlertSettingsRepository settings) {
        this.people = people;
        this.history = history;
        this.settings = settings;
    }

    @Transactional(readOnly = true)
    public ContactAlertSettings settings() {
        return settings.findById(ContactAlertSettings.ONLY_ID).orElseGet(ContactAlertSettings::defaults);
    }

    /** 본인 고객만. 오래된 순서. */
    @Transactional(readOnly = true)
    public List<ContactGap> find(Long owner, LocalDate today) {
        ContactAlertSettings current = settings();
        Map<String, LocalDate> lastMet = history.lastMeetingDates(owner);
        return people.registered(owner).stream()
                .map(person -> toGap(person, lastMet, current, today))
                .filter(Objects::nonNull)
                .sorted(Comparator.comparing(ContactGap::baseDate).thenComparing(ContactGap::personId))
                .toList();
    }

    private ContactGap toGap(PersonService.Registered person, Map<String, LocalDate> lastMet,
                             ContactAlertSettings current, LocalDate today) {
        LocalDate lastMetOn = person.allIds().stream().map(lastMet::get).filter(Objects::nonNull)
                .max(Comparator.naturalOrder()).orElse(null);
        LocalDate base = lastMetOn != null ? lastMetOn : person.registeredOn();
        ContactGapStage stage = stage(base, today, current.getFirstMonths(), current.getSecondMonths());
        return stage == null ? null : new ContactGap(person.personId(), person.name(), person.company(), person.title(),
                lastMetOn, base, ChronoUnit.DAYS.between(base, today), stage);
    }

    /** 달력 기준 개월 수. 1월 31일 + 1개월처럼 날짜가 없으면 그 달의 마지막 날로 본다. */
    static ContactGapStage stage(LocalDate base, LocalDate today, int firstMonths, int secondMonths) {
        if (!base.plusMonths(secondMonths).isAfter(today)) {
            return ContactGapStage.SECOND;
        }
        return base.plusMonths(firstMonths).isAfter(today) ? null : ContactGapStage.FIRST;
    }
}
