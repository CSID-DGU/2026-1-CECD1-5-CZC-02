package com.salesmap.backend.admin;

import com.salesmap.backend.global.response.ApiResponse;
import com.salesmap.backend.global.security.CustomUserPrincipal;
import com.salesmap.backend.user.dto.UserResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 계정 관리. 관리자만 쓸 수 있다 (SecurityConfig의 /api/admin/**). */
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private final AdminUserService users;

    public AdminUserController(AdminUserService users) {
        this.users = users;
    }

    public record CreateRequest(
            @NotBlank(message = "이메일은 필수입니다.")
            @Email(message = "이메일 형식이 올바르지 않습니다.")
            @Size(max = 255, message = "이메일은 255자 이하여야 합니다.")
            String email,

            @NotBlank(message = "이름은 필수입니다.")
            @Size(max = 100, message = "이름은 100자 이하여야 합니다.")
            String name,

            boolean admin
    ) {
    }

    public record AccessRequest(boolean admin, boolean active) {
    }

    @GetMapping
    public ApiResponse<List<UserResponse>> list() {
        return ApiResponse.success(users.list());
    }

    @PostMapping
    public ApiResponse<AdminUserService.TemporaryPassword> create(@Valid @RequestBody CreateRequest request) {
        return ApiResponse.success("계정을 만들었습니다.", users.create(request.email(), request.name(), request.admin()));
    }

    @PutMapping("/{id}/access")
    public ApiResponse<UserResponse> changeAccess(@PathVariable Long id, @RequestBody AccessRequest request,
                                                  @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ApiResponse.success(users.changeAccess(id, request.admin(), request.active(), principal.getOwnerUserId()));
    }

    @PostMapping("/{id}/password-reset")
    public ApiResponse<AdminUserService.TemporaryPassword> resetPassword(
            @PathVariable Long id, @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ApiResponse.success("임시 비밀번호를 만들었습니다.", users.resetPassword(id, principal.getOwnerUserId()));
    }
}
