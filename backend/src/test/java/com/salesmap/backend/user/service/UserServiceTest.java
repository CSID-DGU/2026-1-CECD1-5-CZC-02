package com.salesmap.backend.user.service;

import com.salesmap.backend.user.dto.UserCreateRequest;
import com.salesmap.backend.auth.dto.SignupRequest;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserServiceTest {

    private final UserRepository users = mock(UserRepository.class);
    private final UserService service = new UserService(users, mock(PasswordEncoder.class));

    @Test
    void 본인_정보는_볼_수_있다() {
        when(users.findById(1L)).thenReturn(Optional.of(new User("a@example.test", "가상영업", "x", "USER", UserStatus.ACTIVE)));

        assertThat(service.getUser(1L, 1L).email()).isEqualTo("a@example.test");
    }

    @Test
    void 다른_사람_정보는_조회하지_않는다() {
        assertThatThrownBy(() -> service.getUser(1L, 2L)).isInstanceOf(AccessDeniedException.class);
        verify(users, never()).findById(any());
    }

    @Test
    void 가입_비밀번호는_8자_이상이다() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            Validator validator = factory.getValidator();
            assertThat(validator.validate(new SignupRequest("a@example.test", "가상영업", "1234567"))).hasSize(1);
            assertThat(validator.validate(new SignupRequest("a@example.test", "가상영업", "12345678"))).isEmpty();
            assertThat(validator.validate(new UserCreateRequest("a@example.test", "가상영업", "1234567"))).hasSize(1);
        }
    }
}
