package com.salesmap.backend.auth.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesmap.backend.auth.dto.LoginRequest;
import com.salesmap.backend.auth.dto.PasswordChangeRequest;
import com.salesmap.backend.auth.dto.SignupRequest;
import com.salesmap.backend.global.security.JwtTokenProvider;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceTest {

    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final JwtTokenProvider tokens = new JwtTokenProvider("test-only-".repeat(4), 60_000, new ObjectMapper());

    private AuthService service(boolean signupOpen) {
        return new AuthService(users, encoder, tokens, signupOpen, false);
    }

    private User user(UserStatus status) {
        User user = new User("a@example.test", "가상영업", encoder.encode("old-password"), User.ROLE_USER, status);
        org.springframework.test.util.ReflectionTestUtils.setField(user, "id", 1L);
        return user;
    }

    @Test
    void 계정이_없으면_처음_가입한_사람이_관리자가_된다() {
        when(users.save(any())).thenAnswer(call -> call.getArgument(0));

        assertThat(service(false).getOptions().firstAdmin()).isTrue();
        assertThat(service(false).signup(new SignupRequest("a@example.test", "가상영업", "12345678")).user().role()).isEqualTo("ADMIN");
    }

    @Test
    void 계정이_있으면_기본은_가입을_막는다() {
        when(users.count()).thenReturn(1L);

        assertThat(service(false).getOptions().signupAllowed()).isFalse();
        assertThatThrownBy(() -> service(false).signup(new SignupRequest("b@example.test", "가상영업", "12345678")))
                .isInstanceOf(AccessDeniedException.class);
        verify(users, never()).save(any());
    }

    @Test
    void 가입을_열어도_두_번째부터는_일반_사용자다() {
        when(users.count()).thenReturn(1L);
        when(users.save(any())).thenAnswer(call -> call.getArgument(0));

        assertThat(service(true).getOptions().signupAllowed()).isTrue();
        assertThat(service(true).signup(new SignupRequest("b@example.test", "가상영업", "12345678")).user().role()).isEqualTo("USER");
    }

    @Test
    void 사용_중지된_계정은_로그인할_수_없다() {
        User stopped = user(UserStatus.INACTIVE);
        when(users.findByEmail("a@example.test")).thenReturn(Optional.of(stopped));

        assertThatThrownBy(() -> service(false).login(new LoginRequest("a@example.test", "old-password")))
                .isInstanceOf(DisabledException.class);
    }

    @Test
    void 비밀번호를_바꾸면_임시_상태가_풀리고_이전_토큰은_받지_않는다() {
        User user = user(UserStatus.ACTIVE);
        user.changePassword(encoder.encode("temp-password"), true, 100);
        when(users.findById(1L)).thenReturn(Optional.of(user));

        var response = service(false).changePassword(new PasswordChangeRequest("temp-password", "new-password"), 1L);

        assertThat(response.user().mustChangePassword()).isFalse();
        assertThat(encoder.matches("new-password", user.getPassword())).isTrue();
        assertThat(user.acceptsTokenIssuedAt(100)).isFalse();
        assertThat(user.acceptsTokenIssuedAt(tokens.getIssuedAtEpochSeconds(response.accessToken()))).isTrue();
    }

    @Test
    void 현재_비밀번호가_틀리거나_같은_비밀번호면_바꾸지_않는다() {
        User user = user(UserStatus.ACTIVE);
        when(users.findById(1L)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> service(false).changePassword(new PasswordChangeRequest("wrong-password", "new-password"), 1L))
                .hasMessageContaining("현재 비밀번호");
        assertThatThrownBy(() -> service(false).changePassword(new PasswordChangeRequest("old-password", "old-password"), 1L))
                .hasMessageContaining("다른 비밀번호");
        assertThat(encoder.matches("old-password", user.getPassword())).isTrue();
    }
}
