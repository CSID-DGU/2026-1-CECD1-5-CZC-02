package com.salesmap.backend.global.security;

import com.salesmap.backend.demo.entity.DemoWorkspace;
import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import org.springframework.security.authentication.CredentialsExpiredException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;
    private final DemoWorkspaceRepository demoWorkspaceRepository;

    public CustomUserDetailsService(UserRepository userRepository, DemoWorkspaceRepository demoWorkspaceRepository) {
        this.userRepository = userRepository;
        this.demoWorkspaceRepository = demoWorkspaceRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        User user = userRepository.findByEmail(username)
                .orElseThrow(() -> new UsernameNotFoundException("사용자를 찾을 수 없습니다."));

        return new CustomUserPrincipal(user.getId(), user.getEmail(), user.getPassword(), user.getRole(), user.getStatus());
    }

    /**
     * 로그인 토큰의 주인을 요청마다 DB에서 확인한다. 사용 중지된 계정과 비밀번호를 바꾸기 전에 발급한 토큰은 받지 않는다.
     * 데모 모드가 켜져 있으면 이후 모든 요청을 데모 사용자 데이터로 처리한다(실제 데이터는 그대로 보존).
     */
    @Transactional(readOnly = true)
    public UserDetails loadForToken(Long userId, long issuedAtEpochSeconds) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UsernameNotFoundException("사용자를 찾을 수 없습니다."));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new DisabledException("사용 중지된 계정입니다.");
        }
        if (!user.acceptsTokenIssuedAt(issuedAtEpochSeconds)) {
            throw new CredentialsExpiredException("비밀번호가 바뀌어 다시 로그인해야 합니다.");
        }
        Long effectiveUserId = demoWorkspaceRepository.findByOwnerUserIdAndEnabledTrue(user.getId())
                .map(DemoWorkspace::getDemoUserId)
                .orElse(user.getId());

        return new CustomUserPrincipal(effectiveUserId, user.getId(), user.getEmail(), user.getPassword(),
                user.getRole(), user.getStatus(), user.isMustChangePassword());
    }
}
