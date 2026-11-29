package com.salesmap.backend.task;

import com.salesmap.backend.minutes.service.MeetingNoteService;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Set;

/** AI 호출 동안 DB 트랜잭션을 유지하지 않는다. B의 Fake 빈은 아직 교체하지 않는다. */
@Service
public class TaskDraftService {
    private final MeetingNoteService notes;
    private final TaskAiClient ai;
    private final TaskService tasks;
    public TaskDraftService(MeetingNoteService notes, TaskAiClient ai, TaskService tasks) {
        this.notes = notes; this.ai = ai; this.tasks = tasks;
    }
    public List<TaskDocument> draft(String noteId, Long owner) {
        var note = notes.getMeetingNote(noteId, owner).meetingNote();
        var drafts = ai.extract(note, owner);
        return tasks.importDrafts(drafts, noteId, owner);
    }
    /** 사람이 나중에 추가한 항목만 할 일로 만든다. 이미 만든 할 일은 다시 뽑지 않아 고친 값과 겹치지 않는다. */
    public List<TaskDocument> draftItems(String noteId, Set<String> evidences, Long owner) {
        var note = notes.getMeetingNote(noteId, owner).meetingNote();
        if (!"DRAFT".equals(note.status())) throw new IllegalArgumentException("확정된 회의록에는 할 일을 더 만들 수 없습니다.");
        var fields = new MeetingNoteDocument.Fields(List.of(), List.of(), List.of(),
                only(note.fields().commitments(), evidences), only(note.fields().nextContact(), evidences));
        if (fields.commitments().isEmpty() && fields.nextContact().isEmpty()) return List.of();
        var part = new MeetingNoteDocument(note.noteId(), note.sourceRefs(), note.occurredAt(), note.location(), note.mode(),
                note.participants(), fields, null, note.missingFields(), null, note.status(), note.generatedBy(), note.llmModel());
        return tasks.importDrafts(ai.extract(part, owner), noteId, owner);
    }
    private static List<MeetingNoteDocument.Item> only(List<MeetingNoteDocument.Item> items, Set<String> evidences) {
        return items.stream().filter(item -> evidences.contains(item.evidence())).toList();
    }
}
