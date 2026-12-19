package com.salesmap.backend.integration.entity;

import com.salesmap.backend.global.security.TokenCipher;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.springframework.stereotype.Component;

/** 외부 계정 토큰을 DB에는 암호문으로만 둔다. */
@Component
@Converter
public class TokenEncryptionConverter implements AttributeConverter<String, String> {

    private final TokenCipher cipher;

    public TokenEncryptionConverter(TokenCipher cipher) {
        this.cipher = cipher;
    }

    @Override
    public String convertToDatabaseColumn(String token) {
        return cipher.encrypt(token);
    }

    @Override
    public String convertToEntityAttribute(String stored) {
        return cipher.decrypt(stored);
    }
}
