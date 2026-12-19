package com.salesmap.backend.minutes.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.List;

/**
 * 테스트용 가짜 식별. contracts/examples/identity_resolution 샘플 중
 * mention.name이 상대 이름과 같거나 mention.email이 상대 메일 주소와 같은 것만 돌려준다
 * (예: "홍 부장" → ir_002 후보 상태, "박가상" → ir_003 신규, gildong.hong@gasang-elec.example → ir_001 확정).
 * 샘플에 없는 상대는 식별 결과 없이 둔다 — 지어내지 않는다.
 */
public class FakeIdentityResolutionClient implements IdentityResolutionClient {

    private final ObjectMapper objectMapper;

    public FakeIdentityResolutionClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public List<JsonNode> resolve(String sourceId, List<AttendeeMention> mentions, Long userId) {
        return ContractSamples.readArray(objectMapper, ContractSamples.IDENTITY_RESOLUTION).stream()
                .filter(resolution -> mentions.stream().anyMatch(mention -> matches(mention, resolution.path("mention"))))
                .map(resolution -> {
                    ((ObjectNode) resolution.get("mention")).put("sourceRef", sourceId);
                    return resolution;
                })
                .toList();
    }

    private boolean matches(AttendeeMention mention, JsonNode sample) {
        String sampleName = sample.path("name").asText(null);
        String sampleEmail = sample.path("email").asText(null);
        return (mention.name() != null && mention.name().equals(sampleName))
                || (mention.email() != null && mention.email().equalsIgnoreCase(sampleEmail));
    }
}
