package com.salesmap.backend.admin;

import com.salesmap.backend.autopipeline.service.AutoPipelineService;
import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import com.salesmap.backend.user.dto.UserResponse;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * 관리자의 계정 관리. 계정은 지우지 않고 사용 중지만 한다 (그 사람의 회의록·할 일 기록이 남아야 한다).
 * 임시 비밀번호는 만들 때 한 번만 돌려주고 저장하지 않으며, 받은 사람은 처음 로그인할 때 바꿔야 한다.
 */
@Service
public class AdminUserService {

    // 헷갈리는 글자(0·O, 1·l·I)는 뺀다
    private static final String PASSWORD_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    private static final int PASSWORD_LENGTH = 12;

    private final UserRepository users;
    private final DemoWorkspaceRepository demoWorkspaces;
    private final AutoPipelineService autoPipeline;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom random = new SecureRandom();

    public AdminUserService(UserRepository users, DemoWorkspaceRepository demoWorkspaces,
                            AutoPipelineService autoPipeline, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.demoWorkspaces = demoWorkspaces;
        this.autoPipeline = autoPipeline;
        this.passwordEncoder = passwordEncoder;
    }

    public record TemporaryPassword(UserResponse user, String temporaryPassword) {
        @Override
        public String toString() {
            return "TemporaryPassword[credentials=REDACTED]";
        }
    }

    @Transactional(readOnly = true)
    public List<UserResponse> list() {
        return users.findAll(Sort.by("id")).stream()
                .filter(user -> !demoWorkspaces.existsByDemoUserId(user.getId()))
                .map(UserResponse::from)
                .toList();
    }

    @Transactional
    public TemporaryPassword create(String email, String name, boolean admin) {
        String trimmedEmail = email.trim();
        if (users.existsByEmail(trimmedEmail)) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다.");
        }
        User user = new User(trimmedEmail, name.trim(), "", role(admin), UserStatus.ACTIVE);
        return issueTemporaryPassword(user);
    }

    @Transactional
    public UserResponse changeAccess(Long id, boolean admin, boolean active, Long actorId) {
        User user = find(id);
        if (id.equals(actorId) && (!admin || !active)) {
            throw new IllegalArgumentException("본인의 관리자 권한과 사용 상태는 바꿀 수 없습니다. 다른 관리자에게 요청하세요.");
        }
        boolean losesAdmin = user.isAdmin() && user.getStatus() == UserStatus.ACTIVE && (!admin || !active);
        if (losesAdmin && users.countByRoleAndStatus(User.ROLE_ADMIN, UserStatus.ACTIVE) <= 1) {
            throw new IllegalArgumentException("관리자가 한 명은 남아 있어야 합니다.");
        }
        user.changeRole(role(admin));
        user.changeStatus(active ? UserStatus.ACTIVE : UserStatus.INACTIVE);
        if (!active) {
            // 쓰지 않는 계정의 메일을 뒤에서 계속 모으지 않는다
            autoPipeline.disable(id);
        }
        return UserResponse.from(user);
    }

    @Transactional
    public TemporaryPassword resetPassword(Long id, Long actorId) {
        if (id.equals(actorId)) {
            throw new IllegalArgumentException("본인 비밀번호는 설정 화면에서 바꾸세요.");
        }
        return issueTemporaryPassword(find(id));
    }

    private TemporaryPassword issueTemporaryPassword(User user) {
        String password = newPassword();
        user.changePassword(passwordEncoder.encode(password), true, Instant.now().getEpochSecond());
        return new TemporaryPassword(UserResponse.from(users.save(user)), password);
    }

    private User find(Long id) {
        return users.findById(id)
                .filter(user -> !demoWorkspaces.existsByDemoUserId(user.getId()))
                .orElseThrow(() -> new NoSuchElementException("사용자를 찾을 수 없습니다."));
    }

    private static String role(boolean admin) {
        return admin ? User.ROLE_ADMIN : User.ROLE_USER;
    }

    private String newPassword() {
        StringBuilder password = new StringBuilder(PASSWORD_LENGTH);
        for (int index = 0; index < PASSWORD_LENGTH; index++) {
            password.append(PASSWORD_CHARS.charAt(random.nextInt(PASSWORD_CHARS.length())));
        }
        return password.toString();
    }
}
