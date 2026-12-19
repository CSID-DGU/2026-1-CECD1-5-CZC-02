package com.salesmap.backend.contactgap;

import com.salesmap.backend.person.PersonHistoryService;
import com.salesmap.backend.person.PersonService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ContactGapServiceTest {

    private final PersonService people = mock(PersonService.class);
    private final PersonHistoryService history = mock(PersonHistoryService.class);
    private final ContactGapService service = new ContactGapService(people, history, mock(ContactAlertSettingsRepository.class));

    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {
            "2026-11-16, 2026-12-15, -",
            "2026-11-16, 2026-12-16, FIRST",
            "2026-09-16, 2026-12-15, FIRST",
            "2026-09-16, 2026-12-16, SECOND",
            "2026-01-31, 2026-02-27, -",
            "2026-01-31, 2026-02-28, FIRST",
            "2026-11-30, 2027-02-28, SECOND",
            "2026-12-20, 2026-12-16, -"
    })
    void 달력_기준_한_달과_세_달을_나눈다(LocalDate base, LocalDate today, ContactGapStage expected) {
        assertThat(ContactGapService.stage(base, today, 1, 3)).isEqualTo(expected);
    }

    @Test
    void 마지막_미팅부터_세고_기록이_없으면_등록일부터_센다() {
        when(people.registered(7L)).thenReturn(List.of(
                person("p_1", LocalDate.of(2026, 1, 1), "p_1", "p_4"),
                person("p_2", LocalDate.of(2026, 11, 1), "p_2"),
                person("p_3", LocalDate.of(2026, 1, 1), "p_3")));
        // p_4는 p_1로 합친 사람이라 p_4의 최근 미팅도 p_1의 미팅이다
        when(history.lastMeetingDates(7L)).thenReturn(Map.of(
                "p_1", LocalDate.of(2026, 5, 1), "p_4", LocalDate.of(2026, 9, 1), "p_3", LocalDate.of(2026, 12, 10)));

        List<ContactGap> found = service.find(7L, LocalDate.of(2026, 12, 16));

        assertThat(found).extracting(ContactGap::personId).containsExactly("p_1", "p_2");
        assertThat(found.get(0).lastMetOn()).isEqualTo(LocalDate.of(2026, 9, 1));
        assertThat(found.get(0).stage()).isEqualTo(ContactGapStage.SECOND);
        assertThat(found.get(0).daysSince()).isEqualTo(106);
        assertThat(found.get(1).lastMetOn()).isNull();
        assertThat(found.get(1).baseDate()).isEqualTo(LocalDate.of(2026, 11, 1));
        assertThat(found.get(1).stage()).isEqualTo(ContactGapStage.FIRST);
    }

    private static PersonService.Registered person(String id, LocalDate registeredOn, String... ids) {
        return new PersonService.Registered(id, "가상인물_" + id, "가상회사_0001", null, registeredOn, List.of(ids));
    }
}
