package com.salesmap.backend.minutes;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 테스트용 가짜 구현이 쓰는 contracts/examples 복사본(src/test/resources/contracts-examples/)이 원본과 같은지 검사한다.
 * contracts 샘플이 바뀌면 이 테스트가 실패하니 복사본도 같이 바꾼다.
 */
class ContractSamplesSyncTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @ParameterizedTest
    @ValueSource(strings = {
            "meeting_note.example.json",
            "identity_resolution.example.json"
    })
    void 백엔드_복사본이_contracts_examples와_같다(String fileName) throws Exception {
        try (InputStream copy = new ClassPathResource("contracts-examples/" + fileName).getInputStream()) {
            assertThat(objectMapper.readTree(copy)).isEqualTo(original(fileName));
        }
    }

    private Object original(String fileName) throws Exception {
        return objectMapper.readTree(ContractSchemaValidator.contractsDir().resolve("examples").resolve(fileName).toFile());
    }
}
