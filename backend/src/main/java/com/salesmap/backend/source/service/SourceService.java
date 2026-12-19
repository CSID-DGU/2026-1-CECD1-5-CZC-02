package com.salesmap.backend.source.service;

import com.salesmap.backend.analysis.entity.Analysis;
import com.salesmap.backend.analysis.repository.AnalysisRepository;
import com.salesmap.backend.integration.entity.Integration;
import com.salesmap.backend.integration.repository.IntegrationRepository;
import com.salesmap.backend.source.dto.SourceCreateRequest;
import com.salesmap.backend.source.dto.SourceResponse;
import com.salesmap.backend.source.entity.Source;
import com.salesmap.backend.source.entity.SourceDirection;
import com.salesmap.backend.source.entity.SourceStatus;
import com.salesmap.backend.source.entity.SourceType;
import com.salesmap.backend.source.repository.SourceRepository;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

@Service
public class SourceService {

    private final SourceRepository sourceRepository;
    private final UserRepository userRepository;
    private final IntegrationRepository integrationRepository;
    private final AnalysisRepository analysisRepository;

    public SourceService(
            SourceRepository sourceRepository,
            UserRepository userRepository,
            IntegrationRepository integrationRepository,
            AnalysisRepository analysisRepository
    ) {
        this.sourceRepository = sourceRepository;
        this.userRepository = userRepository;
        this.integrationRepository = integrationRepository;
        this.analysisRepository = analysisRepository;
    }

    @Transactional
    public SourceResponse createSource(SourceCreateRequest request, Long authenticatedUserId) {
        validateRequestedUser(request.userId(), authenticatedUserId);

        User user = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new NoSuchElementException("사용자를 찾을 수 없습니다."));
        Integration integration = findIntegration(request.integrationId(), authenticatedUserId);
        SourceType sourceType = parseSourceType(request.sourceType());
        String externalSourceId = normalizeExternalSourceId(request.externalSourceId());
        validateExternalSource(externalSourceId, integration, sourceType);

        SourceStatus status = isCollectedSource(request, externalSourceId) ? SourceStatus.COLLECTED : SourceStatus.CREATED;

        boolean hasSender = request.senderEmail() != null && !request.senderEmail().isBlank();
        Source source = hasSender
                ? new Source(
                        user,
                        integration,
                        null,
                        sourceType,
                        externalSourceId,
                        request.title(),
                        request.content(),
                        status,
                        request.collectedAt(),
                        SourceDirection.RECEIVED,
                        request.senderName(),
                        request.senderEmail().trim(),
                        user.getName(),
                        user.getEmail(),
                        request.sentAt()
                )
                : new Source(
                        user,
                        integration,
                        sourceType,
                        externalSourceId,
                        request.title(),
                        request.content(),
                        status,
                        request.collectedAt()
                );

        return SourceResponse.from(sourceRepository.save(source));
    }

    @Transactional(readOnly = true)
    public SourceResponse getSource(Long sourceId, Long authenticatedUserId) {
        Source source = sourceRepository.findById(sourceId)
                .orElseThrow(() -> new NoSuchElementException("원본 데이터를 찾을 수 없습니다."));

        if (!source.getUser().getId().equals(authenticatedUserId)) {
            throw new AccessDeniedException("해당 원본 데이터에 접근할 권한이 없습니다.");
        }

        if (source.getStatus() == SourceStatus.DELETED) {
            throw new NoSuchElementException("삭제된 메일입니다.");
        }

        return SourceResponse.from(source);
    }

    @Transactional
    public void deleteSource(Long sourceId, Long authenticatedUserId) {
        Source source = sourceRepository.findById(sourceId)
                .orElseThrow(() -> new NoSuchElementException("원본 데이터를 찾을 수 없습니다."));

        if (!source.getUser().getId().equals(authenticatedUserId)) {
            throw new AccessDeniedException("해당 원본 데이터에 접근할 권한이 없습니다.");
        }

        source.markDeleted();
    }

    @Transactional(readOnly = true)
    public List<SourceResponse> getSourcesByUser(Long requestedUserId, Long authenticatedUserId, int page, int size) {
        validateRequestedUser(requestedUserId, authenticatedUserId);

        if (!userRepository.existsById(authenticatedUserId)) {
            throw new NoSuchElementException("사용자를 찾을 수 없습니다.");
        }

        PageRequest pageRequest = PageRequest.of(
                normalizePage(page),
                normalizeSize(size),
                Sort.by(Sort.Direction.DESC, "sentAt")
                        .and(Sort.by(Sort.Direction.DESC, "createdAt"))
        );

        // 메일함 목록은 메일만. 미팅 메모(MEETING_NOTE) 원본은 회의록 화면에서 본다.
        List<Source> sources = sourceRepository.findByUserIdAndSourceTypeAndStatusNot(
                        authenticatedUserId,
                        SourceType.EMAIL,
                        SourceStatus.DELETED,
                        pageRequest
                ).getContent();
        Map<Long, Analysis> latestAnalyses = latestAnalysisBySource(sources);

        return sources.stream()
                .map(source -> SourceResponse.from(source, latestAnalyses.get(source.getId())))
                .toList();
    }

    /**
     * 목록의 메일마다 가장 최근 분석을 한 번의 조회로 찾는다 (목록에 영업/업무 외 표시용).
     * 묶음(스레드) 분석은 메일 한 통에만 붙으므로, 자기 분석이 없는 메일은 같은 묶음의 최근 분석을 쓴다.
     */
    private Map<Long, Analysis> latestAnalysisBySource(List<Source> sources) {
        Map<Long, Analysis> latest = new HashMap<>();
        if (sources.isEmpty()) {
            return latest;
        }

        Map<Long, Long> groupIdBySourceId = new HashMap<>();
        for (Source source : sources) {
            if (source.getSourceGroup() != null) {
                groupIdBySourceId.put(source.getId(), source.getSourceGroup().getId());
            }
        }

        Map<Long, Analysis> latestByGroup = new HashMap<>();
        for (Analysis analysis : analysisRepository.findBySourceIdIn(sources.stream().map(Source::getId).toList())) {
            Long sourceId = analysis.getSource().getId();
            latest.merge(sourceId, analysis, SourceService::newer);
            Long groupId = groupIdBySourceId.get(sourceId);
            if (groupId != null) {
                latestByGroup.merge(groupId, analysis, SourceService::newer);
            }
        }
        groupIdBySourceId.forEach((sourceId, groupId) -> {
            Analysis groupAnalysis = latestByGroup.get(groupId);
            if (groupAnalysis != null) {
                latest.putIfAbsent(sourceId, groupAnalysis);
            }
        });
        return latest;
    }

    private static Analysis newer(Analysis left, Analysis right) {
        return right.getId() > left.getId() ? right : left;
    }

    private int normalizePage(int page) {
        return Math.max(page, 0);
    }

    private int normalizeSize(int size) {
        if (size < 1) {
            return 10;
        }

        return Math.min(size, 100);
    }

    private Integration findIntegration(Long integrationId, Long userId) {
        if (integrationId == null) {
            return null;
        }

        Integration integration = integrationRepository.findById(integrationId)
                .orElseThrow(() -> new NoSuchElementException("연동 정보를 찾을 수 없습니다."));

        if (!integration.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("해당 사용자의 연동 정보가 아닙니다.");
        }

        return integration;
    }

    private void validateRequestedUser(Long requestedUserId, Long authenticatedUserId) {
        if (requestedUserId != null && !requestedUserId.equals(authenticatedUserId)) {
            throw new AccessDeniedException("다른 사용자의 데이터에 접근할 수 없습니다.");
        }
    }

    private String normalizeExternalSourceId(String externalSourceId) {
        if (externalSourceId == null || externalSourceId.isBlank()) {
            return null;
        }

        return externalSourceId.trim();
    }

    private void validateExternalSource(String externalSourceId, Integration integration, SourceType sourceType) {
        if (externalSourceId == null) {
            return;
        }

        if (integration == null) {
            throw new IllegalArgumentException("외부 원본 ID가 있는 데이터는 연동 정보가 필요합니다.");
        }

        boolean duplicated = sourceRepository.existsByIntegrationIdAndSourceTypeAndExternalSourceId(
                integration.getId(),
                sourceType,
                externalSourceId
        );

        if (duplicated) {
            throw new IllegalArgumentException("이미 저장된 외부 원본 데이터입니다.");
        }
    }

    private boolean isCollectedSource(SourceCreateRequest request, String externalSourceId) {
        return request.integrationId() != null
                || externalSourceId != null
                || request.collectedAt() != null;
    }

    private SourceType parseSourceType(String sourceType) {
        try {
            return SourceType.valueOf(sourceType.trim().toUpperCase());
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("지원하지 않는 원본 데이터 타입입니다.");
        }
    }
}
