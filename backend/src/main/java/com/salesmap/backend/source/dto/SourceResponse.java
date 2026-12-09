package com.salesmap.backend.source.dto;

import com.salesmap.backend.analysis.entity.Analysis;
import com.salesmap.backend.source.entity.Source;
import com.salesmap.backend.source.entity.SourceDirection;
import com.salesmap.backend.source.entity.SourceStatus;
import com.salesmap.backend.source.entity.SourceType;

import java.time.LocalDateTime;

public record SourceResponse(
        Long sourceId,
        Long userId,
        Long integrationId,
        Long sourceGroupId,
        String externalGroupId,
        SourceType sourceType,
        String externalSourceId,
        String title,
        String content,
        SourceStatus status,
        LocalDateTime collectedAt,
        SourceDirection direction,
        String senderName,
        String senderEmail,
        String receiverNames,
        String receiverEmails,
        LocalDateTime sentAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        // 메일함 목록에서만 채운다. 분석 전이면 모두 null.
        String analysisBusinessType,
        String analysisActionType,
        String analysisStatus
) {

    public static SourceResponse from(Source source) {
        return from(source, null);
    }

    /** latestAnalysis: 이 메일(또는 같은 묶음)의 가장 최근 분석. 없으면 null. */
    public static SourceResponse from(Source source, Analysis latestAnalysis) {
        Long integrationId = source.getIntegration() == null ? null : source.getIntegration().getId();
        Long sourceGroupId = source.getSourceGroup() == null ? null : source.getSourceGroup().getId();
        String externalGroupId = source.getSourceGroup() == null ? null : source.getSourceGroup().getExternalGroupId();

        return new SourceResponse(
                source.getId(),
                source.getUser().getId(),
                integrationId,
                sourceGroupId,
                externalGroupId,
                source.getSourceType(),
                source.getExternalSourceId(),
                source.getTitle(),
                source.getContent(),
                source.getStatus(),
                source.getCollectedAt(),
                source.getDirection(),
                source.getSenderName(),
                source.getSenderEmail(),
                source.getReceiverNames(),
                source.getReceiverEmails(),
                source.getSentAt(),
                source.getCreatedAt(),
                source.getUpdatedAt(),
                latestAnalysis == null ? null : latestAnalysis.getBusinessType(),
                latestAnalysis == null ? null : latestAnalysis.getActionType(),
                latestAnalysis == null || latestAnalysis.getStatus() == null ? null : latestAnalysis.getStatus().name()
        );
    }
}
