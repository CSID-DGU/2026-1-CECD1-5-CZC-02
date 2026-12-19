package com.salesmap.backend.global.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import com.salesmap.backend.global.security.CustomUserDetailsService;
import com.salesmap.backend.global.security.JwtAuthenticationFilter;
import com.salesmap.backend.global.security.JwtTokenProvider;
import com.salesmap.backend.global.security.RestAccessDeniedHandler;
import com.salesmap.backend.global.security.RestAuthenticationEntryPoint;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import com.salesmap.backend.user.repository.UserRepository;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 누가 어떤 주소를 열 수 있는지와, 화면 파일을 같은 주소에서 내보내는 규칙. */
@SpringJUnitWebConfig(SecurityConfigTest.Config.class)
class SecurityConfigTest {

    @TempDir
    static Path dist;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws IOException {
        Files.writeString(dist.resolve("index.html"), "screen");
        Files.createDirectories(dist.resolve("assets"));
        Files.writeString(dist.resolve("assets/app-1a2b.js"), "script");
        registry.add("jwt.secret", () -> "test-only-".repeat(4));
        registry.add("jwt.access-token-expiration-ms", () -> 60_000);
        registry.add("cors.allowed-origins", () -> "http://localhost:5173");
        registry.add("frontend.dist-path", () -> dist.toString());
    }

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import({SecurityConfig.class, FrontendConfig.class, JwtTokenProvider.class, JwtAuthenticationFilter.class,
            CustomUserDetailsService.class, RestAccessDeniedHandler.class, RestAuthenticationEntryPoint.class})
    static class Config {
        @Bean
        ObjectMapper objectMapper() {
            return new ObjectMapper();
        }

        @Bean
        UserRepository userRepository() {
            return mock(UserRepository.class);
        }

        @Bean
        DemoWorkspaceRepository demoWorkspaceRepository() {
            return mock(DemoWorkspaceRepository.class);
        }

        @Bean
        Probe probe() {
            return new Probe();
        }
    }

    @RestController
    static class Probe {
        @GetMapping({"/api/auth/options", "/api/auth/me", "/api/tasks", "/api/admin/users"})
        String ok() {
            return "ok";
        }
    }

    @Autowired
    private WebApplicationContext context;
    @Autowired
    private Filter springSecurityFilterChain;
    @Autowired
    private UserRepository users;
    @Autowired
    private JwtTokenProvider tokens;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(springSecurityFilterChain).build();
    }

    private String login(User user) {
        ReflectionTestUtils.setField(user, "id", 1L);
        when(users.findById(1L)).thenReturn(Optional.of(user));
        return "Bearer " + tokens.createAccessToken(1L, user.getEmail(), user.getRole());
    }

    private static User user(String role) {
        return new User("a@example.test", "가상영업", "x", role, UserStatus.ACTIVE);
    }

    private void assertOpen(String path, String token, int expected) throws Exception {
        var request = get(path);
        if (token != null) {
            request.header(HttpHeaders.AUTHORIZATION, token);
        }
        assertThat(mvc.perform(request).andReturn().getResponse().getStatus()).as(path).isEqualTo(expected);
    }

    @Test
    void 로그인하지_않으면_로그인_화면에_필요한_것만_열린다() throws Exception {
        assertOpen("/api/auth/options", null, 200);
        assertOpen("/api/auth/me", null, 401);
        assertOpen("/api/tasks", null, 401);
        assertOpen("/api/admin/users", null, 401);
    }

    @Test
    void 관리자_주소는_관리자만_연다() throws Exception {
        String member = login(user(User.ROLE_USER));
        assertOpen("/api/tasks", member, 200);
        assertOpen("/api/admin/users", member, 403);

        assertOpen("/api/admin/users", login(user(User.ROLE_ADMIN)), 200);
    }

    @Test
    void 권한은_토큰이_아니라_DB의_현재_값을_따른다() throws Exception {
        User admin = user(User.ROLE_ADMIN);
        String token = login(admin);
        admin.changeRole(User.ROLE_USER);

        assertOpen("/api/admin/users", token, 403);
    }

    @Test
    void 임시_비밀번호면_비밀번호를_바꾸기_전까지_다른_것은_못_연다() throws Exception {
        User admin = user(User.ROLE_ADMIN);
        admin.changePassword("x", true, 0);
        String token = login(admin);

        assertOpen("/api/auth/me", token, 200);
        assertOpen("/api/tasks", token, 403);
        assertOpen("/api/admin/users", token, 403);
    }

    @Test
    void 사용_중지됐거나_비밀번호를_바꾸기_전_토큰은_받지_않는다() throws Exception {
        User member = user(User.ROLE_USER);
        String token = login(member);
        member.changePassword("y", false, Long.MAX_VALUE);
        assertOpen("/api/tasks", token, 401);

        User stopped = user(User.ROLE_USER);
        String stoppedToken = login(stopped);
        stopped.changeStatus(UserStatus.INACTIVE);
        assertOpen("/api/tasks", stoppedToken, 401);
    }

    @Test
    void 화면_주소는_index를_주고_없는_파일과_API는_404다() throws Exception {
        mvc.perform(get("/")).andExpect(forwardedUrl("/index.html"));
        mvc.perform(get("/tasks")).andExpect(status().isOk()).andExpect(content().string("screen"));
        mvc.perform(get("/minutes/mn_1")).andExpect(status().isOk()).andExpect(content().string("screen"));
        mvc.perform(get("/assets/app-1a2b.js")).andExpect(status().isOk()).andExpect(content().string("script"));
        assertOpen("/assets/none.js", null, 404);
        assertOpen("/application.properties", null, 404);
        assertOpen("/api/nothing", login(user(User.ROLE_USER)), 404);
        mvc.perform(post("/tasks")).andExpect(status().isUnauthorized());
    }
}
