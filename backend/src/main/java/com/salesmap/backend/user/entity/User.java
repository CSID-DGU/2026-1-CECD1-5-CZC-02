package com.salesmap.backend.user.entity;

import com.salesmap.backend.global.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
public class User extends BaseEntity {

    public static final String ROLE_USER = "USER";
    public static final String ROLE_ADMIN = "ADMIN";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 255)
    private String password;

    @Column(nullable = false, length = 50)
    private String role;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private UserStatus status;

    // 자동 수집·분석 모드. 서버를 재시작해도 유지되도록 DB에 저장한다(null = 꺼짐).
    @Column
    private Boolean autoPipelineEnabled;

    // 관리자가 만든 임시 비밀번호라 처음 로그인하면 바꿔야 하는 상태(null = 아님)
    @Column
    private Boolean mustChangePassword;

    // 이 시각(epoch 초) 전에 발급한 로그인 토큰은 받지 않는다. 비밀번호를 바꾸면 갱신한다
    @Column
    private Long tokensValidFrom;

    protected User() {
    }

    public User(String email, String name, String password, String role, UserStatus status) {
        this.email = email;
        this.name = name;
        this.password = password;
        this.role = role;
        this.status = status;
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getName() {
        return name;
    }

    public String getPassword() {
        return password;
    }

    public String getRole() {
        return role;
    }

    public UserStatus getStatus() {
        return status;
    }

    public boolean isAdmin() {
        return ROLE_ADMIN.equals(role);
    }

    public boolean isMustChangePassword() {
        return Boolean.TRUE.equals(mustChangePassword);
    }

    public boolean acceptsTokenIssuedAt(long issuedAtEpochSeconds) {
        return tokensValidFrom == null || issuedAtEpochSeconds >= tokensValidFrom;
    }

    public void changeRole(String role) {
        this.role = role;
    }

    public void changeStatus(UserStatus status) {
        this.status = status;
    }

    /** 비밀번호를 바꾸고 이전에 발급한 로그인 토큰을 모두 끊는다. */
    public void changePassword(String encodedPassword, boolean temporary, long nowEpochSeconds) {
        this.password = encodedPassword;
        this.mustChangePassword = temporary;
        this.tokensValidFrom = nowEpochSeconds;
    }

    public boolean isAutoPipelineEnabled() {
        return Boolean.TRUE.equals(autoPipelineEnabled);
    }

    public void changeAutoPipelineEnabled(boolean enabled) {
        this.autoPipelineEnabled = enabled;
    }
}
