package com.salesmap.backend.task;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesmap.backend.revision.dto.RevisionCreateRequest;
import com.salesmap.backend.revision.service.RevisionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TaskRevisionDispatcherTest {
    TaskRevisionRepository outbox = mock(TaskRevisionRepository.class);
    RevisionService revisions = mock(RevisionService.class);
    PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    TaskRevisionDispatcher dispatcher = new TaskRevisionDispatcher(outbox, revisions, new ObjectMapper(), transactions);

    static TaskRevision row(String targetId) {
        return new TaskRevision(7L, """
            {"screen":"TASK_REVIEW","targetType":"TASK","targetId":"%s","fieldName":"taskType",
            "proposedValue":"NONE","finalValue":"MEETING_PREP","action":"EDITED",
            "proposedBy":"LLM","modelVersion":null}
            """.formatted(targetId));
    }

    @BeforeEach void transactionStatus() {
        when(transactions.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
    }

    void queue(TaskRevision... rows) {
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < rows.length; i++) {
            ids.add(i + 1L);
            when(outbox.lockById(i + 1L)).thenReturn(Optional.of(rows[i]));
        }
        when(outbox.findIdsAfter(eq(0L), any())).thenReturn(ids);
    }

    @Test void forwardsOwnerAndProposalThenRemovesDeliveredRow() {
        TaskRevision row = row("t_12");
        queue(row);
        dispatcher.deliver();
        var order = inOrder(revisions, outbox, transactions);
        order.verify(revisions).create(argThat(request -> request.targetId().equals("t_12")
                && request.proposedBy().equals("LLM") && request.modelVersion() == null
                && request.proposedValue().asText().equals("NONE")), eq(7L));
        order.verify(outbox).delete(row);
        order.verify(transactions).commit(any());
    }

    @Test void failedRowStaysInQueueAndDoesNotBlockLaterRows() {
        TaskRevision bad = row("t_1"), good = row("t_2");
        queue(bad, good);
        when(revisions.create(argThat(request -> request != null && request.targetId().equals("t_1")), eq(7L)))
                .thenThrow(new IllegalStateException("DB failure"));
        assertDoesNotThrow(dispatcher::deliver);
        verify(outbox, never()).delete(bad);
        verify(transactions).rollback(any());
        verify(outbox).delete(good);
        verify(transactions).commit(any());
    }

    @Test void unreadablePayloadStaysAndLaterRowsAreDelivered() {
        TaskRevision broken = new TaskRevision(7L, "{깨진 값"), good = row("t_2");
        queue(broken, good);
        assertDoesNotThrow(dispatcher::deliver);
        verify(outbox, never()).delete(broken);
        verify(outbox).delete(good);
    }

    @Test void skipsRowAlreadyDeliveredElsewhere() {
        when(outbox.findIdsAfter(eq(0L), any())).thenReturn(List.of(5L));
        when(outbox.lockById(5L)).thenReturn(Optional.empty());
        dispatcher.deliver();
        verify(revisions, never()).create(any(RevisionCreateRequest.class), any());
    }
}
