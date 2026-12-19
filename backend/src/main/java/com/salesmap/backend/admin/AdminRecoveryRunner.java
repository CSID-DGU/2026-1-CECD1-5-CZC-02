package com.salesmap.backend.admin;

import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * 관리자로 로그인할 수 없게 됐을 때의 복구. 서버 설정 파일을 고칠 수 있는 사람만 쓸 수 있다.
 * ADMIN_EMAIL의 계정을 관리자로 만들고, ADMIN_RESET_PASSWORD가 있으면 그 값을 임시 비밀번호로 바꾼다.
 */
@Component
public class AdminRecoveryRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminRecoveryRunner.class);
    private static final int MIN_PASSWORD_LENGTH = 8;

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String resetPassword;

    public AdminRecoveryRunner(UserRepository users, PasswordEncoder passwordEncoder,
                               @Value("${auth.admin-email:}") String adminEmail,
                               @Value("${auth.admin-reset-password:}") String resetPassword) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.resetPassword = resetPassword;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments arguments) {
        if (adminEmail.isBlank()) {
            if (users.count() > 0 && !users.existsByRoleAndStatus(User.ROLE_ADMIN, UserStatus.ACTIVE)) {
                log.warn("관리자 계정이 없습니다. 설정 파일에 ADMIN_EMAIL=<관리자로 쓸 계정 이메일>을 넣고 다시 시작하세요.");
            }
            return;
        }

        User user = users.findByEmail(adminEmail.trim()).orElse(null);
        if (user == null) {
            log.warn("ADMIN_EMAIL에 적은 계정이 없습니다. 먼저 가입한 계정의 이메일을 적으세요.");
            return;
        }
        user.changeRole(User.ROLE_ADMIN);
        user.changeStatus(UserStatus.ACTIVE);

        if (!resetPassword.isBlank()) {
            if (resetPassword.length() < MIN_PASSWORD_LENGTH) {
                log.warn("ADMIN_RESET_PASSWORD는 {}자 이상이어야 합니다. 비밀번호를 바꾸지 않았습니다.", MIN_PASSWORD_LENGTH);
                return;
            }
            user.changePassword(passwordEncoder.encode(resetPassword), true, Instant.now().getEpochSecond());
            log.warn("관리자 비밀번호를 ADMIN_RESET_PASSWORD 값으로 바꿨습니다. 로그인해 새 비밀번호로 바꾼 뒤, "
                    + "설정 파일에서 ADMIN_RESET_PASSWORD를 지우세요. 남겨 두면 다시 시작할 때마다 되돌아갑니다.");
        }
    }
}
