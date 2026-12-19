package com.salesmap.backend.global.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TokenCipherTest {

    private static final String KEY = "test-only-".repeat(4);

    private final TokenCipher cipher = new TokenCipher(KEY);

    @Test
    void 암호화한_토큰은_원문이_보이지_않고_다시_풀린다() {
        String stored = cipher.encrypt("fake-refresh-token");

        assertThat(stored).startsWith("enc:v1:").doesNotContain("fake-refresh-token");
        assertThat(cipher.decrypt(stored)).isEqualTo("fake-refresh-token");
        assertThat(cipher.encrypt("fake-refresh-token")).isNotEqualTo(stored);
    }

    @Test
    void 암호화_전에_저장된_값은_그대로_읽는다() {
        assertThat(cipher.decrypt("old-plain-token")).isEqualTo("old-plain-token");
        assertThat(cipher.decrypt(null)).isNull();
    }

    @Test
    void 키가_바뀌면_빈_값을_준다() {
        assertThat(new TokenCipher("other-key-".repeat(4)).decrypt(cipher.encrypt("fake-token"))).isEmpty();
    }

    @Test
    void 비었거나_짧거나_공개된_값이면_시작하지_않는다() {
        for (String bad : new String[]{"", "short", "dev-salesmap-jwt-secret-key-change-me-please-keep-it-long"}) {
            assertThatThrownBy(() -> RequiredSecrets.check("JWT_SECRET", bad))
                    .isInstanceOf(IllegalStateException.class).hasMessageContaining("JWT_SECRET");
        }
    }
}
