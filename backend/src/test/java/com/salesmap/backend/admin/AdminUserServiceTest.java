package com.salesmap.backend.admin;

import com.salesmap.backend.autopipeline.service.AutoPipelineService;
import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminUserServiceTest {

    private final UserRepository users = mock(UserRepository.class);
    private final DemoWorkspaceRepository demos = mock(DemoWorkspaceRepository.class);
    private final AutoPipelineService autoPipeline = mock(AutoPipelineService.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final AdminUserService service = new AdminUserService(users, demos, autoPipeline, encoder);

    private final User admin = user(1L, "admin@example.test", User.ROLE_ADMIN);
    private final User member = user(2L, "member@example.test", User.ROLE_USER);

    private static User user(Long id, String email, String role) {
        User user = new User(email, "가상영업", "x", role, UserStatus.ACTIVE);
        ReflectionTestUtils.setField(user, "id", id);
        return user;
    }

    @BeforeEach
    void setUp() {
        when(users.findById(1L)).thenReturn(Optional.of(admin));
        when(users.findById(2L)).thenReturn(Optional.of(member));
        when(users.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void 임시_비밀번호로_만든_계정은_처음에_비밀번호를_바꿔야_한다() {
        var created = service.create(" new@example.test ", "가상신입", false);

        assertThat(created.user().email()).isEqualTo("new@example.test");
        assertThat(created.user().mustChangePassword()).isTrue();
        assertThat(created.temporaryPassword()).hasSize(12);
        assertThat(created.toString()).doesNotContain(created.temporaryPassword());
        assertThat(service.create("b@example.test", "가상신입", false).temporaryPassword()).isNotEqualTo(created.temporaryPassword());
    }

    @Test
    void 이미_있는_이메일로는_만들_수_없다() {
        when(users.existsByEmail("member@example.test")).thenReturn(true);

        assertThatThrownBy(() -> service.create("member@example.test", "가상신입", false)).hasMessageContaining("이미 사용 중");
    }

    @Test
    void 사용을_중지하면_자동_수집도_끈다() {
        service.changeAccess(2L, false, false, 1L);

        assertThat(member.getStatus()).isEqualTo(UserStatus.INACTIVE);
        verify(autoPipeline).disable(2L);
    }

    @Test
    void 본인과_마지막_관리자는_내릴_수_없다() {
        when(users.countByRoleAndStatus(User.ROLE_ADMIN, UserStatus.ACTIVE)).thenReturn(1L);

        assertThatThrownBy(() -> service.changeAccess(1L, false, true, 1L)).hasMessageContaining("본인");
        assertThatThrownBy(() -> service.changeAccess(1L, true, false, 9L)).hasMessageContaining("한 명은");
        assertThat(admin.isAdmin()).isTrue();
        assertThat(admin.getStatus()).isEqualTo(UserStatus.ACTIVE);
        verify(autoPipeline, never()).disable(anyLong());
    }

    @Test
    void 비밀번호_재설정은_다른_사람_것만_한다() {
        assertThatThrownBy(() -> service.resetPassword(1L, 1L)).hasMessageContaining("설정 화면");

        var reset = service.resetPassword(2L, 1L);
        assertThat(encoder.matches(reset.temporaryPassword(), member.getPassword())).isTrue();
        assertThat(member.isMustChangePassword()).isTrue();
    }

    @Test
    void 데모_사용자는_목록에_없고_바꿀_수도_없다() {
        when(users.findAll(any(Sort.class))).thenReturn(List.of(admin, member));
        when(demos.existsByDemoUserId(2L)).thenReturn(true);

        assertThat(service.list()).extracting(user -> user.id()).containsExactly(1L);
        assertThatThrownBy(() -> service.resetPassword(2L, 1L)).isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void 설정_파일로_관리자를_되살린다() {
        when(users.findByEmail("member@example.test")).thenReturn(Optional.of(member));
        member.changeStatus(UserStatus.INACTIVE);

        new AdminRecoveryRunner(users, encoder, "member@example.test", "recovery-password").run(new DefaultApplicationArguments());

        assertThat(member.isAdmin()).isTrue();
        assertThat(member.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(member.isMustChangePassword()).isTrue();
        assertThat(encoder.matches("recovery-password", member.getPassword())).isTrue();
    }

    @Test
    void 복구_비밀번호가_없거나_짧으면_비밀번호는_그대로다() {
        when(users.findByEmail("member@example.test")).thenReturn(Optional.of(member));

        new AdminRecoveryRunner(users, encoder, "member@example.test", "").run(new DefaultApplicationArguments());
        new AdminRecoveryRunner(users, encoder, "member@example.test", "short").run(new DefaultApplicationArguments());

        assertThat(member.isAdmin()).isTrue();
        assertThat(member.getPassword()).isEqualTo("x");
    }
}
