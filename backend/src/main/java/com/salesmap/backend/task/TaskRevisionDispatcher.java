package com.salesmap.backend.task;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesmap.backend.revision.dto.RevisionCreateRequest;
import com.salesmap.backend.revision.service.RevisionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 할 일 수정 기록을 한 행씩 전달한다. 공식 저장과 큐 삭제를 행마다 한 트랜잭션으로 처리하고,
 * 실패한 행은 큐에 남겨 다음 번에 다시 시도한다. 한 행의 실패가 뒤 행을 막지 않는다.
 */
@Service
public class TaskRevisionDispatcher {
    private static final Logger log = LoggerFactory.getLogger(TaskRevisionDispatcher.class);
    private static final int PAGE_SIZE = 100;

    private final TaskRevisionRepository outbox;
    private final RevisionService revisions;
    private final ObjectMapper mapper;
    private final TransactionTemplate perRow;
    // 같은 행이 10초마다 로그를 채우지 않게 처음 실패할 때만 남긴다
    private final Set<Long> reported = ConcurrentHashMap.newKeySet();

    public TaskRevisionDispatcher(TaskRevisionRepository outbox, RevisionService revisions, ObjectMapper mapper,
                                  PlatformTransactionManager transactions) {
        this.outbox = outbox;
        this.revisions = revisions;
        this.mapper = mapper;
        this.perRow = new TransactionTemplate(transactions);
    }

    @Scheduled(fixedDelayString = "${task.revision.interval-ms:10000}")
    public void deliver() {
        long after = 0;
        while (true) {
            List<Long> ids = outbox.findIdsAfter(after, PageRequest.of(0, PAGE_SIZE));
            for (Long id : ids) {
                deliverOne(id);
                after = id;
            }
            if (ids.size() < PAGE_SIZE) return;
        }
    }

    private void deliverOne(Long id) {
        try {
            perRow.executeWithoutResult(status -> outbox.lockById(id).ifPresent(this::send));
            reported.remove(id);
        } catch (RuntimeException error) {
            // 수정 값이 담긴 예외 메시지는 로그에 옮기지 않는다
            if (reported.add(id))
                log.warn("할 일 수정 기록을 전달하지 못해 큐에 남깁니다. outboxId={}, 오류={}", id, error.getClass().getSimpleName());
        }
    }

    private void send(TaskRevision row) {
        try {
            var node = mapper.readTree(row.getPayload());
            var request = new RevisionCreateRequest(node.path("screen").asText(), node.path("targetType").asText(),
                    node.path("targetId").asText(), node.path("fieldName").asText(),
                    node.get("proposedValue"), node.get("finalValue"), node.path("action").asText(),
                    node.path("proposedBy").asText(), node.path("modelVersion").isNull() ? null : node.path("modelVersion").asText());
            revisions.create(request, row.getOwnerId());
            outbox.delete(row);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("할 일 수정 기록을 읽을 수 없습니다.", error);
        }
    }
}
