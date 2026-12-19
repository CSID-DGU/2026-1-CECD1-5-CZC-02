package com.salesmap.backend.contactgap;

import com.salesmap.backend.contactgap.ContactAlertSettingsService.Values;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ContactAlertSettingsServiceTest {

    private final ContactAlertSettingsRepository repository = mock(ContactAlertSettingsRepository.class);
    private final ContactAlertSettingsService service = new ContactAlertSettingsService(repository);

    @BeforeEach
    void setUp() {
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void 처음에는_메일이_꺼져_있고_한_달과_세_달이다() {
        ContactAlertSettings defaults = ContactAlertSettings.defaults();
        assertThat(defaults.isMailEnabled()).isFalse();
        assertThat(defaults.getFirstMonths()).isEqualTo(1);
        assertThat(defaults.getSecondMonths()).isEqualTo(3);
        assertThat(defaults.getSecondRecipients()).isEmpty();
    }

    @Test
    void 주소는_소문자로_정리하고_중복과_빈_줄을_뺀다() {
        var saved = service.update(new Values(true, 2, 6, "08:30",
                List.of(" Boss@Example.test ", "", "boss@example.test", "head@example.test")), 1L);

        assertThat(saved.getSecondRecipients()).containsExactly("boss@example.test", "head@example.test");
        assertThat(saved.getFirstMonths()).isEqualTo(2);
        assertThat(saved.getSendTime()).isEqualTo("08:30");
    }

    @Test
    void 잘못된_값은_저장하지_않는다() {
        assertThatThrownBy(() -> service.update(new Values(true, 3, 3, "09:00", List.of()), 1L)).hasMessageContaining("길어야");
        assertThatThrownBy(() -> service.update(new Values(true, 0, 3, "09:00", List.of()), 1L)).hasMessageContaining("기간");
        assertThatThrownBy(() -> service.update(new Values(true, 1, 25, "09:00", List.of()), 1L)).hasMessageContaining("기간");
        for (String time : new String[]{null, "9:00", "24:00", "09:60"}) {
            assertThatThrownBy(() -> service.update(new Values(true, 1, 3, time, List.of()), 1L)).hasMessageContaining("시각");
        }
        for (String address : new String[]{"boss", "boss@example", "a@example.test,b@example.test", "a@example.test\nb@example.test"}) {
            assertThatThrownBy(() -> service.update(new Values(true, 1, 3, "09:00", List.of(address)), 1L)).hasMessageContaining("주소 형식");
        }
    }
}
