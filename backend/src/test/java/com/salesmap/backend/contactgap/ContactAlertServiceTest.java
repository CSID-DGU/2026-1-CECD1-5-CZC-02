package com.salesmap.backend.contactgap;

import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ContactAlertServiceTest {

    private static final LocalDateTime WEDNESDAY = LocalDateTime.of(2026, 12, 16, 9, 0);
    private static final String BOSS = "boss@example.test";

    private final UserRepository users = mock(UserRepository.class);
    private final DemoWorkspaceRepository demos = mock(DemoWorkspaceRepository.class);
    private final ContactGapService gaps = mock(ContactGapService.class);
    private final ContactAlertSettingsRepository settingsRepository = mock(ContactAlertSettingsRepository.class);
    private final ContactAlertDeliveryRepository deliveries = mock(ContactAlertDeliveryRepository.class);
    private final FakeMail mail = new FakeMail();
    private final ContactAlertSettings settings = ContactAlertSettings.defaults();
    private final List<ContactAlertDelivery> saved = new ArrayList<>();
    private final ContactAlertService service = new ContactAlertService(users, demos, gaps, settingsRepository, deliveries,
            mail, "http://localhost:8080");

    private record Sent(String to, String subject, String body) {
    }

    private static class FakeMail implements AlertMailSender {
        final List<Sent> sent = new ArrayList<>();
        final Set<String> broken = new HashSet<>();
        boolean configured = true;

        @Override
        public boolean configured() {
            return configured;
        }

        @Override
        public void send(String to, String subject, String body) {
            if (broken.contains(to)) {
                throw new MailSendException("fake failure");
            }
            sent.add(new Sent(to, subject, body));
        }
    }

    @BeforeEach
    void setUp() {
        settings.change(true, 1, 3, "09:00", List.of(BOSS), 1L, WEDNESDAY);
        when(gaps.settings()).thenReturn(settings);
        when(settingsRepository.findById(1L)).thenReturn(Optional.of(settings));
        when(users.findByStatusOrderByIdAsc(UserStatus.ACTIVE)).thenReturn(List.of(
                user(1L, "A@example.test", "가상담당_1"), user(2L, "b@example.test", "가상담당_2")));
        when(deliveries.saveAll(anyList())).thenAnswer(call -> {
            saved.addAll(call.getArgument(0));
            return call.getArgument(0);
        });
        when(deliveries.findByRecipientAndPersonIdIn(anyString(), anyList())).thenAnswer(call -> saved.stream()
                .filter(row -> call.getArgument(0).equals(field(row, "recipient"))).toList());
        when(deliveries.existsByRecipientAndSentOn(anyString(), any())).thenAnswer(call -> saved.stream()
                .anyMatch(row -> call.getArgument(0).equals(field(row, "recipient"))
                        && call.getArgument(1).equals(field(row, "sentOn"))));
    }

    private static Object field(ContactAlertDelivery row, String name) {
        return ReflectionTestUtils.getField(row, name);
    }

    private static User user(Long id, String email, String name) {
        User user = new User(email, name, "x", User.ROLE_USER, UserStatus.ACTIVE);
        ReflectionTestUtils.setField(user, "id", id);
        return user;
    }

    private static ContactGap gap(String personId, ContactGapStage stage, LocalDate base) {
        return new ContactGap(personId, "가상인물_" + personId, "가상회사_0001", "과장", base, base, 40, stage);
    }

    private void found(long owner, ContactGap... items) {
        when(gaps.find(eq(owner), any())).thenReturn(List.of(items));
    }

    @Test
    void 첫_단계는_담당자에게만_두_번째_단계는_등록한_사람에게도_간다() {
        found(1L, gap("p_1", ContactGapStage.FIRST, LocalDate.of(2026, 11, 1)), gap("p_2", ContactGapStage.SECOND, LocalDate.of(2026, 8, 1)));
        found(2L, gap("p_3", ContactGapStage.SECOND, LocalDate.of(2026, 7, 1)));

        service.runIfDue(WEDNESDAY);

        assertThat(mail.sent).extracting(Sent::to).containsExactly("a@example.test", BOSS, "b@example.test");
        assertThat(mail.sent.get(0).subject()).endsWith("고객 2명");
        assertThat(mail.sent.get(0).body()).contains("가상인물_p_1 과장 (가상회사_0001) · 담당 가상담당_1", "1개월 이상", "3개월 이상");
        // 등록한 사람은 모든 담당자의 2단계만 한 통으로 받는다
        assertThat(mail.sent.get(1).body()).contains("가상인물_p_2", "담당 가상담당_2").doesNotContain("가상인물_p_1", "1개월 이상");
        assertThat(settings.getLastRunResult()).isEqualTo("3명에게 보냈습니다.");
    }

    @Test
    void 같은_고객_단계는_한_번만_보내고_새로_만나면_다시_센다() {
        found(1L, gap("p_1", ContactGapStage.FIRST, LocalDate.of(2026, 11, 1)));
        service.runIfDue(WEDNESDAY);
        service.runIfDue(WEDNESDAY.plusMinutes(10));
        service.runIfDue(WEDNESDAY.plusDays(1));
        assertThat(mail.sent).hasSize(1);

        found(1L, gap("p_1", ContactGapStage.FIRST, LocalDate.of(2026, 11, 17)));
        service.runIfDue(WEDNESDAY.plusDays(1).plusMinutes(10));
        assertThat(mail.sent).hasSize(2);
    }

    @Test
    void 하루에_한_통만_보내고_늦게_생긴_고객은_다음_영업일에_보낸다() {
        found(1L, gap("p_1", ContactGapStage.FIRST, LocalDate.of(2026, 11, 1)));
        service.runIfDue(WEDNESDAY);
        found(1L, gap("p_1", ContactGapStage.FIRST, LocalDate.of(2026, 11, 1)), gap("p_9", ContactGapStage.FIRST, LocalDate.of(2026, 11, 2)));
        service.runIfDue(WEDNESDAY.plusHours(1));
        assertThat(mail.sent).hasSize(1);

        service.runIfDue(WEDNESDAY.plusDays(1));
        assertThat(mail.sent).hasSize(2);
        assertThat(mail.sent.get(1).body()).contains("가상인물_p_9").doesNotContain("가상인물_p_1");
    }

    @Test
    void 보내지_못하면_기록하지_않고_다시_시도한다() {
        found(1L, gap("p_1", ContactGapStage.SECOND, LocalDate.of(2026, 8, 1)));
        mail.broken.add(BOSS);
        service.runIfDue(WEDNESDAY);
        assertThat(mail.sent).extracting(Sent::to).containsExactly("a@example.test");
        assertThat(settings.getLastRunResult()).contains("실패 1명", BOSS);

        mail.broken.clear();
        service.runIfDue(WEDNESDAY.plusMinutes(10));
        assertThat(mail.sent).extracting(Sent::to).containsExactly("a@example.test", BOSS);
    }

    @Test
    void 담당자가_등록한_사람이기도_하면_한_통만_간다() {
        settings.change(true, 1, 3, "09:00", List.of("a@example.test"), 1L, WEDNESDAY);
        found(1L, gap("p_1", ContactGapStage.SECOND, LocalDate.of(2026, 8, 1)));
        found(2L, gap("p_2", ContactGapStage.SECOND, LocalDate.of(2026, 8, 1)));

        service.runIfDue(WEDNESDAY);

        assertThat(mail.sent).extracting(Sent::to).containsExactly("a@example.test", "b@example.test");
        assertThat(mail.sent.get(0).body()).contains("가상인물_p_1", "가상인물_p_2");
    }

    @Test
    void 보낼_때가_아니면_보내지_않는다() {
        found(1L, gap("p_1", ContactGapStage.FIRST, LocalDate.of(2026, 11, 1)));

        service.runIfDue(WEDNESDAY.minusMinutes(1));
        service.runIfDue(LocalDateTime.of(2026, 12, 19, 10, 0));
        service.runIfDue(LocalDateTime.of(2026, 12, 25, 10, 0));
        mail.configured = false;
        service.runIfDue(WEDNESDAY);
        mail.configured = true;
        settings.change(false, 1, 3, "09:00", List.of(BOSS), 1L, WEDNESDAY);
        service.runIfDue(WEDNESDAY);

        assertThat(mail.sent).isEmpty();
    }

    @Test
    void 데모_사용자의_가짜_고객은_알리지_않는다() {
        when(demos.existsByDemoUserId(1L)).thenReturn(true);
        found(1L, gap("p_1", ContactGapStage.SECOND, LocalDate.of(2026, 8, 1)));

        service.runIfDue(WEDNESDAY);

        assertThat(mail.sent).isEmpty();
    }

    @Test
    void 시험_메일에는_고객_정보가_없고_실패하면_이유를_알려준다() {
        service.sendTest("a@example.test");
        assertThat(mail.sent.get(0).body()).doesNotContain("가상인물");

        mail.broken.add("a@example.test");
        assertThatThrownBy(() -> service.sendTest("a@example.test")).hasMessageContaining("보내지 못했습니다");
        mail.configured = false;
        assertThatThrownBy(() -> service.sendTest("a@example.test")).hasMessageContaining("MAIL_HOST");
    }
}
