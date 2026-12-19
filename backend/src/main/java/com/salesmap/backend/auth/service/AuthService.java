package com.salesmap.backend.auth.service;

import com.salesmap.backend.auth.dto.AuthOptionsResponse;
import com.salesmap.backend.auth.dto.AuthResponse;
import com.salesmap.backend.auth.dto.LoginRequest;
import com.salesmap.backend.auth.dto.PasswordChangeRequest;
import com.salesmap.backend.auth.dto.SignupRequest;
import com.salesmap.backend.global.security.JwtTokenProvider;
import com.salesmap.backend.user.dto.UserResponse;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.NoSuchElementException;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final boolean signupOpen;
    private final boolean demoAvailable;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            @Value("${auth.signup-open:false}") boolean signupOpen,
            @Value("${demo.enabled:false}") boolean demoAvailable
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.signupOpen = signupOpen;
        this.demoAvailable = demoAvailable;
    }

    /** 로그인 화면이 무엇을 보여 줄지 정하는 값. 로그인 전에도 볼 수 있으므로 계정 정보는 넣지 않는다. */
    @Transactional(readOnly = true)
    public AuthOptionsResponse getOptions() {
        boolean firstAdmin = userRepository.count() == 0;
        return new AuthOptionsResponse(firstAdmin, firstAdmin || signupOpen, demoAvailable);
    }

    /** 빈 DB에 처음 가입한 사람이 관리자가 된다. 그 뒤에는 관리자가 계정을 만든다 (SIGNUP_OPEN=true면 누구나 가입). */
    @Transactional
    public AuthResponse signup(SignupRequest request) {
        boolean firstAdmin = userRepository.count() == 0;
        if (!firstAdmin && !signupOpen) {
            throw new AccessDeniedException("회원가입이 닫혀 있습니다. 관리자에게 계정을 만들어 달라고 요청하세요.");
        }
        if (userRepository.existsByEmail(request.email())) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다.");
        }

        User user = new User(
                request.email(),
                request.name(),
                passwordEncoder.encode(request.password()),
                firstAdmin ? User.ROLE_ADMIN : User.ROLE_USER,
                UserStatus.ACTIVE
        );

        return issueToken(userRepository.save(user));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.email())
                .orElseThrow(() -> new BadCredentialsException("이메일 또는 비밀번호가 올바르지 않습니다."));

        if (!passwordEncoder.matches(request.password(), user.getPassword())) {
            throw new BadCredentialsException("이메일 또는 비밀번호가 올바르지 않습니다.");
        }

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new DisabledException("사용이 중지된 계정입니다. 관리자에게 문의하세요.");
        }

        return issueToken(user);
    }

    /** 본인 비밀번호를 바꾼다. 다른 기기의 로그인은 모두 끊기고, 이 화면은 새 토큰으로 이어 쓴다. */
    @Transactional
    public AuthResponse changePassword(PasswordChangeRequest request, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("사용자를 찾을 수 없습니다."));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPassword())) {
            throw new IllegalArgumentException("현재 비밀번호가 올바르지 않습니다.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPassword())) {
            throw new IllegalArgumentException("지금 쓰는 비밀번호와 다른 비밀번호를 입력하세요.");
        }

        user.changePassword(passwordEncoder.encode(request.newPassword()), false, Instant.now().getEpochSecond());

        return issueToken(user);
    }

    @Transactional(readOnly = true)
    public UserResponse getMe(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("사용자를 찾을 수 없습니다."));

        return UserResponse.from(user);
    }

    private AuthResponse issueToken(User user) {
        return new AuthResponse(
                "Bearer",
                jwtTokenProvider.createAccessToken(user.getId(), user.getEmail(), user.getRole()),
                jwtTokenProvider.getAccessTokenExpirationSeconds(),
                UserResponse.from(user)
        );
    }
}
