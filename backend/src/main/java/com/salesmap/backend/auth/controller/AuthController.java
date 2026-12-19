package com.salesmap.backend.auth.controller;

import com.salesmap.backend.auth.dto.AuthOptionsResponse;
import com.salesmap.backend.auth.dto.AuthResponse;
import com.salesmap.backend.auth.dto.LoginRequest;
import com.salesmap.backend.auth.dto.PasswordChangeRequest;
import com.salesmap.backend.auth.dto.SignupRequest;
import com.salesmap.backend.auth.service.AuthService;
import com.salesmap.backend.global.response.ApiResponse;
import com.salesmap.backend.global.security.CustomUserPrincipal;
import com.salesmap.backend.user.dto.UserResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/signup")
    public ApiResponse<AuthResponse> signup(@Valid @RequestBody SignupRequest request) {
        return ApiResponse.success("회원가입이 완료되었습니다.", authService.signup(request));
    }

    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ApiResponse.success("로그인이 완료되었습니다.", authService.login(request));
    }

    @GetMapping("/options")
    public ApiResponse<AuthOptionsResponse> getOptions() {
        return ApiResponse.success(authService.getOptions());
    }

    @PutMapping("/password")
    public ApiResponse<AuthResponse> changePassword(
            @Valid @RequestBody PasswordChangeRequest request,
            @AuthenticationPrincipal CustomUserPrincipal principal
    ) {
        // 데모 모드에서도 실제로 로그인한 계정의 비밀번호를 바꾼다
        return ApiResponse.success("비밀번호를 바꿨습니다.", authService.changePassword(request, principal.getOwnerUserId()));
    }

    @GetMapping("/me")
    public ApiResponse<UserResponse> getMe(@AuthenticationPrincipal CustomUserPrincipal principal) {
        return ApiResponse.success(authService.getMe(principal.getUserId()));
    }
}
