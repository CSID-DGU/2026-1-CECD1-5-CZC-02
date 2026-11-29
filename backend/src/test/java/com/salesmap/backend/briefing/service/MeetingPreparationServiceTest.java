package com.salesmap.backend.briefing.service;

import com.salesmap.backend.briefing.dto.MeetingPreparationResponse;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.Fields;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.Item;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.Participant;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.PerPerson;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument.SourceRef;
import com.salesmap.backend.minutes.dto.MeetingNoteResponse;
import com.salesmap.backend.minutes.entity.MeetingNote;
import com.salesmap.backend.minutes.entity.MeetingNoteStatus;
import com.salesmap.backend.minutes.repository.MeetingNoteRepository;
import com.salesmap.backend.minutes.service.MeetingNoteService;
import com.salesmap.backend.person.PersonDocument;
import com.salesmap.backend.person.PersonHistoryService;
import com.salesmap.backend.person.PersonService;
import com.salesmap.backend.task.TaskDocument;
import com.salesmap.backend.task.TaskService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class MeetingPreparationServiceTest {
    private static final Long OWNER = 7L;
    private final TaskService tasks = mock(TaskService.class);
    private final PersonService people = mock(PersonService.class);
    private final PersonHistoryService history = mock(PersonHistoryService.class);
    private final MeetingNoteRepository notes = mock(MeetingNoteRepository.class);
    private final MeetingNoteService meetings = mock(MeetingNoteService.class);
    private final TaskScheduleLookup schedules = mock(TaskScheduleLookup.class);
    private final MeetingPreparationService service = new MeetingPreparationService(tasks, people, history, notes, meetings,
            schedules, new PreparationRules(), Clock.fixed(Instant.parse("2026-11-29T01:00:00Z"), ZoneId.of("Asia/Seoul")));

    @BeforeEach
    void person() {
        when(people.get("p_1", OWNER)).thenReturn(new PersonDocument("p_1", "이가상", List.of(), "가상전자", null, "부장",
                List.of(), List.of(), List.of(), List.of(), null, true));
        when(schedules.find(any(), eq(OWNER))).thenReturn(TaskScheduleLookup.Slot.NONE);
        when(people.historyIds("p_1", OWNER)).thenReturn(Set.of("p_1", "p_9"));
    }

    @Test
    void collectsSummaryOpenPromisesAndQuestionsOnlyFromRecordedSentences() {
        TaskDocument meeting = task("t_5", null, "이가상 부장 미팅", "2026-11-30", "p_1", "MEETING_PREP", "미팅 잡음", "CONFIRMED");
        MeetingNoteDocument latest = note("mn_2", "2026-11-20T10:00:00", "MEETING_NOTE", new Fields(
                List.of(item("인력 2명 추가 검토")), List.of(item("프로필 먼저 요청")), List.of(item("단가 부담")),
                List.of(item("계약서 초안 송부"), item("투입 시기 회신 (고객 측)"), item("제안서 전달")), List.of()),
                List.of("nextContact"));
        MeetingNoteDocument old = note("mn_1", "2026-11-01T10:00:00", "EMAIL",
                new Fields(List.of(item("예전 논의")), List.of(), List.of(item("예전 우려")), List.of(), List.of()), List.of());
        given(meeting, List.of(old, latest),
                linked("t_6", "mn_2", "계약서 초안 송부", "2026-11-27", "CONFIRMED"),
                linked("t_7", "mn_2", "투입 시기 회신 (고객 측) — 이행 여부 확인", null, "CONFIRMED"),
                linked("t_8", "mn_2", "제안서 전달", "2026-11-25", "DONE"));
        when(schedules.find("t_5", OWNER)).thenReturn(new TaskScheduleLookup.Slot("2026-11-30T14:00:00", true));

        MeetingPreparationResponse result = service.prepare("t_5", OWNER);

        assertThat(result.meetingAt()).isEqualTo("2026-11-30T14:00:00");
        assertThat(result.onCalendar()).isTrue();
        assertThat(result.counterparts()).singleElement().satisfies(person -> assertThat(person.name()).isEqualTo("이가상"));
        assertThat(result.contacts()).isEqualTo(new MeetingPreparationResponse.Contacts(1, 1, "2026-11-20T10:00:00"));
        assertThat(result.summary()).extracting(MeetingPreparationResponse.Line::text)
                .containsExactly("인력 2명 추가 검토", "프로필 먼저 요청", "단가 부담");
        assertThat(result.summary()).allSatisfy(line -> {
            assertThat(line.source().noteId()).isEqualTo("mn_2");
            assertThat(line.source().evidence()).isEqualTo("원문: " + line.text());
        });
        assertThat(result.openPromises()).extracting(p -> p.side() + "|" + p.text() + "|" + p.state())
                .containsExactly("OURS|계약서 초안 송부|OVERDUE", "CUSTOMER|투입 시기 회신|OPEN");
        assertThat(result.questions()).extracting(q -> q.kind() + "|" + q.text())
                .containsExactly("NO_REPLY|투입 시기 회신", "CONCERN|단가 부담", "MISSING|다음 일정");
        assertThat(result.openTaskCount()).isEqualTo(2);
    }

    @Test
    void promiseWithoutTaskIsUnknownAndCancelledPromiseIsHidden() {
        TaskDocument meeting = task("t_5", null, "미팅", "2026-11-30", "p_1", "MEETING_PREP", "근거", "CONFIRMED");
        MeetingNoteDocument note = note("mn_2", null, "MEETING_NOTE", new Fields(List.of(), List.of(), List.of(),
                List.of(item("이어진 할 일 없음"), item("취소한 약속")), List.of()), List.of());
        given(meeting, List.of(note), linked("t_6", "mn_2", "취소한 약속", null, "CANCELLED"));

        MeetingPreparationResponse result = service.prepare("t_5", OWNER);

        assertThat(result.openPromises()).singleElement().satisfies(promise -> {
            assertThat(promise.text()).isEqualTo("이어진 할 일 없음");
            assertThat(promise.state()).isEqualTo("UNKNOWN");
        });
        assertThat(result.contacts().lastAt()).isNull();
    }

    @Test
    void editedTaskTextStillLinksByEvidenceButSharedEvidenceNeedsMatchingText() {
        TaskDocument meeting = task("t_5", null, "미팅", "2026-11-30", "p_1", "MEETING_PREP", "근거", "CONFIRMED");
        Item first = new Item("자료 전달", "자료와 견적을 보내기로 함"), second = new Item("견적 전달", "자료와 견적을 보내기로 함");
        MeetingNoteDocument note = note("mn_2", "2026-11-20T10:00:00", "MEETING_NOTE", new Fields(List.of(), List.of(), List.of(),
                List.of(item("원래 문장"), first, second), List.of()), List.of());
        given(meeting, List.of(note),
                task("t_6", "mn_2", "사람이 고친 문장", "2026-12-10", "p_1", "NONE", "원문: 원래 문장", "CONFIRMED"),
                task("t_7", "mn_2", "자료 전달", null, "p_1", "NONE", "자료와 견적을 보내기로 함", "DONE"),
                task("t_8", "mn_2", "견적 전달", null, "p_1", "NONE", "자료와 견적을 보내기로 함", "CONFIRMED"));

        assertThat(service.prepare("t_5", OWNER).openPromises()).extracting(p -> p.text() + "|" + p.taskId())
                .containsExactly("원래 문장|t_6", "견적 전달|t_8");
    }

    @Test
    void lightNoteUsesOnlyThisPersonsCells() {
        TaskDocument meeting = task("t_5", null, "미팅", "2026-11-30", "p_1", "MEETING_PREP", "근거", "CONFIRMED");
        MeetingNoteDocument note = new MeetingNoteDocument("mn_3", List.of(new SourceRef("src_3", "MEETING_NOTE")),
                "2026-11-20T10:00:00", null, "LIGHT", List.of(), null, List.of(
                new PerPerson("이가상", "p_9", item("연장 희망"), item("단가 인상"), item("회신하기")),
                new PerPerson("박가상", "p_2", item("다른 사람 현황"), null, item("다른 사람 약속"))),
                List.of("perPerson[1].request"), null, "CONFIRMED", "LLM", null);
        given(meeting, List.of(note));

        MeetingPreparationResponse result = service.prepare("t_5", OWNER);

        assertThat(result.summary()).extracting(MeetingPreparationResponse.Line::text).containsExactly("연장 희망", "단가 인상");
        assertThat(result.openPromises()).extracting(MeetingPreparationResponse.Promise::text).containsExactly("회신하기");
        assertThat(result.questions()).isEmpty();
    }

    @Test
    void withoutCounterpartUsesConfirmedSourceNoteAndLeavesUnknownEmpty() {
        TaskDocument meeting = task("t_5", "mn_2", "재방문", null, null, "VISIT_PREP", "재방문하기로", "CONFIRMED");
        MeetingNote row = mock(MeetingNote.class);
        when(row.getId()).thenReturn(2L);
        when(row.getStatus()).thenReturn(MeetingNoteStatus.CONFIRMED);
        when(notes.findByUserId(OWNER)).thenReturn(List.of(row));
        MeetingNoteDocument document = new MeetingNoteDocument("mn_2", List.of(new SourceRef("src_2", "MEETING_NOTE")), null, null,
                "FULL", List.of(new Participant("이름만 아는 사람", null, null)),
                new Fields(List.of(item("논의")), List.of(), List.of(), List.of(), List.of()), null, List.of(), null, "CONFIRMED", "LLM", null);
        MeetingNoteResponse response = mock(MeetingNoteResponse.class);
        when(response.meetingNote()).thenReturn(document);
        when(meetings.getMeetingNote("mn_2", OWNER)).thenReturn(response);
        when(tasks.get("t_5", OWNER)).thenReturn(meeting);
        when(tasks.listReadable(OWNER)).thenReturn(List.of(meeting));

        MeetingPreparationResponse result = service.prepare("t_5", OWNER);

        assertThat(result.counterparts()).isEmpty();
        assertThat(result.summary()).extracting(MeetingPreparationResponse.Line::text).containsExactly("논의");
    }

    @Test
    void missingPersonOrHistoryStaysEmptyInsteadOfFailing() {
        TaskDocument meeting = task("t_5", null, "미팅", "2026-11-30", "p_404", "MEETING_PREP", "근거", "CONFIRMED");
        when(people.get("p_404", OWNER)).thenThrow(new NoSuchElementException("없음"));
        when(tasks.get("t_5", OWNER)).thenReturn(meeting);
        when(tasks.listReadable(OWNER)).thenReturn(List.of(meeting));

        MeetingPreparationResponse result = service.prepare("t_5", OWNER);

        assertThat(result.counterparts()).isEmpty();
        assertThat(result.summary()).isEmpty();
        assertThat(result.openPromises()).isEmpty();
        assertThat(result.questions()).isEmpty();
        assertThat(result.contacts().lastAt()).isNull();
        assertThat(result.preparationItems()).isNotEmpty();
    }

    private void given(TaskDocument target, List<MeetingNoteDocument> found, TaskDocument... others) {
        when(tasks.get(target.taskId(), OWNER)).thenReturn(target);
        List<TaskDocument> all = new java.util.ArrayList<>(List.of(others));
        all.add(target);
        when(tasks.listReadable(OWNER)).thenReturn(all);
        when(history.list(any(), anyInt(), anyInt(), eq(OWNER))).thenReturn(found);
    }

    private static Item item(String text) {
        return new Item(text, "원문: " + text);
    }

    private static MeetingNoteDocument note(String id, String at, String sourceType, Fields fields, List<String> missing) {
        return new MeetingNoteDocument(id, List.of(new SourceRef("src_1", sourceType)), at, null, "FULL",
                List.of(new Participant("이가상", "ir_1", "p_1")), fields, null, missing, null, "CONFIRMED", "LLM", null);
    }

    /** 회의록 약속에서 나온 할 일: 근거는 약속의 원문과 같다. */
    private static TaskDocument linked(String id, String noteId, String content, String due, String status) {
        String evidence = "원문: " + content.replace(" — 이행 여부 확인", "");
        return task(id, noteId, content, due, "p_1", "NONE", evidence, status);
    }

    private static TaskDocument task(String id, String noteId, String content, String due, String person, String type,
                                     String evidence, String status) {
        return new TaskDocument(id, noteId, content, due, false, "user_7", person, "EXPLICIT", type, 1.0, "RULE", evidence, null, status);
    }
}
