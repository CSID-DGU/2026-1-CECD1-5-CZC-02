package com.salesmap.backend.global.security;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;
import com.salesmap.backend.user.entity.UserStatus;

public class CustomUserPrincipal implements UserDetails {

    private final Long userId;
    private final Long ownerUserId;
    private final String email;
    private final String password;
    private final String role;
    private final UserStatus status;
    private final boolean mustChangePassword;

    public CustomUserPrincipal(Long userId, String email, String password, String role, UserStatus status) {
        this(userId, userId, email, password, role, status, false);
    }

    public CustomUserPrincipal(Long userId, Long ownerUserId, String email, String password, String role,
                               UserStatus status, boolean mustChangePassword) {
        this.userId = userId;
        this.ownerUserId = ownerUserId;
        this.email = email;
        this.password = password;
        this.role = role;
        this.status = status;
        this.mustChangePassword = mustChangePassword;
    }

    /** 데이터 조회·저장에 쓰는 사용자. 데모 모드면 데모 사용자다. */
    public Long getUserId() {
        return userId;
    }

    /** 실제로 로그인한 사용자. 데모 모드 on/off처럼 계정 자체에 대한 동작에 쓴다. */
    public Long getOwnerUserId() {
        return ownerUserId;
    }

    public String getRole() {
        return role;
    }

    /** 임시 비밀번호 상태면 비밀번호를 바꾸는 것 말고는 아무것도 못 하게 일반 권한을 주지 않는다. */
    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        if (mustChangePassword) {
            return List.of(new SimpleGrantedAuthority("ROLE_PASSWORD_CHANGE"));
        }
        return List.of(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isEnabled() {
        return status == UserStatus.ACTIVE;
    }
}
