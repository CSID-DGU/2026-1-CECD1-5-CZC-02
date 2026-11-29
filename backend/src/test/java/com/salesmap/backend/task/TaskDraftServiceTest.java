package com.salesmap.backend.task;

import com.salesmap.backend.minutes.dto.MeetingNoteDocument;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.Fields;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.Item;
import com.salesmap.backend.minutes.dto.MeetingNoteResponse;
import com.salesmap.backend.minutes.service.MeetingNoteService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import java.util.List;
import java.util.Set;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TaskDraftServiceTest {
    MeetingNoteService notes = mock(MeetingNoteService.class);
    TaskAiClient ai = mock(TaskAiClient.class);
    TaskService tasks = mock(TaskService.class);
    TaskDraftService service = new TaskDraftService(notes, ai, tasks);

    private void note(String status) {
        MeetingNoteDocument document = new MeetingNoteDocument("mn_1", List.of(), "2026-11-28T15:00:00", null, "FULL", List.of(),
                new Fields(List.of(new Item("논의", "논의함")), List.of(), List.of(),
                        List.of(new Item("계약서 초안 송부", "계약서를 보내기로 함"), new Item("투입 시기 회신 (고객 측)", "다시 알려 주기로 함")),
                        List.of(new Item("12월 2일 미팅", "다시 미팅하기로 함"))),
                null, List.of(), null, status, null, null);
        MeetingNoteResponse response = mock(MeetingNoteResponse.class);
        when(response.meetingNote()).thenReturn(document);
        when(notes.getMeetingNote("mn_1", 7L)).thenReturn(response);
    }

    @Test void onlyNewItemsAreSentSoEditedTasksAreNotDuplicated() {
        note("DRAFT");
        when(ai.extract(any(), eq(7L))).thenReturn(List.of());

        service.draftItems("mn_1", Set.of("다시 알려 주기로 함"), 7L);

        ArgumentCaptor<MeetingNoteDocument> sent = ArgumentCaptor.forClass(MeetingNoteDocument.class);
        verify(ai).extract(sent.capture(), eq(7L));
        assertThat(sent.getValue().fields().commitments()).extracting(Item::evidence).containsExactly("다시 알려 주기로 함");
        assertThat(sent.getValue().fields().nextContact()).isEmpty();
        assertThat(sent.getValue().fields().discussion()).isEmpty();
        assertThat(sent.getValue().occurredAt()).isEqualTo("2026-11-28T15:00:00");
        verify(tasks).importDrafts(List.of(), "mn_1", 7L);
    }

    @Test void evidenceOutsideThePromisesCreatesNothing() {
        note("DRAFT");

        assertThat(service.draftItems("mn_1", Set.of("논의함"), 7L)).isEmpty();
        verifyNoInteractions(ai, tasks);
    }

    @Test void confirmedNoteIsNotExtended() {
        note("CONFIRMED");

        assertThatThrownBy(() -> service.draftItems("mn_1", Set.of("다시 알려 주기로 함"), 7L)).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(ai, tasks);
    }
}
