package com.salesmap.backend.briefing.service;

import com.salesmap.backend.briefing.dto.MeetingPreparationResponse;
import com.salesmap.backend.briefing.dto.MeetingPreparationResponse.Contacts;
import com.salesmap.backend.briefing.dto.MeetingPreparationResponse.Counterpart;
import com.salesmap.backend.briefing.dto.MeetingPreparationResponse.Line;
import com.salesmap.backend.briefing.dto.MeetingPreparationResponse.Promise;
import com.salesmap.backend.briefing.dto.MeetingPreparationResponse.Question;
import com.salesmap.backend.briefing.dto.MeetingPreparationResponse.Source;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument;
import com.salesmap.backend.minutes.entity.MeetingNote;
import com.salesmap.backend.minutes.entity.MeetingNoteStatus;
import com.salesmap.backend.minutes.repository.MeetingNoteRepository;
import com.salesmap.backend.minutes.service.MeetingNoteService;
import com.salesmap.backend.person.PersonDocument;
import com.salesmap.backend.person.PersonHistoryService;
import com.salesmap.backend.person.PersonService;
import com.salesmap.backend.task.TaskDocument;
import com.salesmap.backend.task.TaskService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;

/**
 * S-01 미팅 준비 브리핑: 같은 상대의 확정 회의록과 할 일에서 지난 요지·남은 약속·물어볼 것을 규칙으로 모은다.
 * LLM을 쓰지 않는다. 문장을 새로 만들지 않고 회의록 문항을 그대로 보여 주며, 없는 값은 추측하지 않는다.
 */
@Service
public class MeetingPreparationService {
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final int HISTORY_SIZE = 20;
    private static final String CUSTOMER_SIDE = "(고객 측)";

    private final TaskService tasks;
    private final PersonService people;
    private final PersonHistoryService history;
    private final MeetingNoteRepository notes;
    private final MeetingNoteService meetings;
    private final TaskScheduleLookup schedules;
    private final PreparationRules rules;
    private final Clock clock;

    @Autowired
    public MeetingPreparationService(TaskService tasks, PersonService people, PersonHistoryService history,
                                     MeetingNoteRepository notes, MeetingNoteService meetings,
                                     TaskScheduleLookup schedules, PreparationRules rules) {
        this(tasks, people, history, notes, meetings, schedules, rules, Clock.system(KST));
    }

    MeetingPreparationService(TaskService tasks, PersonService people, PersonHistoryService history,
                              MeetingNoteRepository notes, MeetingNoteService meetings,
                              TaskScheduleLookup schedules, PreparationRules rules, Clock clock) {
        this.tasks = tasks;
        this.people = people;
        this.history = history;
        this.notes = notes;
        this.meetings = meetings;
        this.schedules = schedules;
        this.rules = rules;
        this.clock = clock;
    }

    // 트랜잭션을 걸지 않는다: 대장에서 찾을 수 없는 상대가 있어도 나머지를 보여 줘야 한다.
    public MeetingPreparationResponse prepare(String taskId, Long owner) {
        TaskDocument target = tasks.get(taskId, owner);
        MeetingNoteDocument sourceNote = confirmedNote(target.noteId(), owner);

        Map<String, Counterpart> counterparts = new LinkedHashMap<>();
        Set<String> personIds = new LinkedHashSet<>();
        Map<String, MeetingNoteDocument> related = new LinkedHashMap<>();
        for (String personId : counterpartIds(target, sourceNote)) {
            try {
                PersonDocument person = people.get(personId, owner);
                counterparts.putIfAbsent(person.personId(),
                        new Counterpart(person.personId(), person.name(), person.company(), person.title()));
                personIds.addAll(people.historyIds(personId, owner));
                history.list(personId, 0, HISTORY_SIZE, owner)
                        .forEach(note -> related.putIfAbsent(note.noteId(), note));
            } catch (NoSuchElementException ignored) {
                // 찾을 수 없는 상대는 비워 둔다 (화면이 "확인 필요"로 표시)
            }
        }
        if (sourceNote != null) related.putIfAbsent(sourceNote.noteId(), sourceNote);

        List<MeetingNoteDocument> ordered = related.values().stream()
                .sorted(Comparator.comparing(MeetingNoteDocument::occurredAt,
                                Comparator.nullsLast(Comparator.<String>reverseOrder()))
                        .thenComparing(note -> noteNumber(note.noteId()), Comparator.reverseOrder()))
                .toList();
        List<TaskDocument> all = tasks.listReadable(owner);
        TaskScheduleLookup.Slot slot = schedules.find(target.taskId(), owner);
        List<Promise> promises = openPromises(ordered, personIds, all, target, LocalDate.now(clock));

        return new MeetingPreparationResponse(target.taskId(), target.taskType(), target.content(), target.dueDate(),
                target.status(), target.evidence(), slot.at(), slot.onCalendar(),
                List.copyOf(counterparts.values()), contacts(ordered), summary(ordered, personIds),
                promises, questions(ordered, promises),
                openTaskCount(all, target, personIds, related.keySet()), rules.items(target));
    }

    private static List<String> counterpartIds(TaskDocument target, MeetingNoteDocument note) {
        if (target.counterpartPersonId() != null) return List.of(target.counterpartPersonId());
        if (note == null) return List.of();
        Set<String> ids = new LinkedHashSet<>();
        if (note.participants() != null)
            note.participants().forEach(person -> { if (person.personId() != null) ids.add(person.personId()); });
        if (note.perPerson() != null)
            note.perPerson().forEach(person -> { if (person.personId() != null) ids.add(person.personId()); });
        return List.copyOf(ids);
    }

    private MeetingNoteDocument confirmedNote(String noteId, Long owner) {
        if (noteId == null) return null;
        for (MeetingNote note : notes.findByUserId(owner)) {
            if (noteId.equals("mn_" + note.getId()) && note.getStatus() == MeetingNoteStatus.CONFIRMED)
                return meetings.getMeetingNote(noteId, owner).meetingNote();
        }
        return null;
    }

    private static Contacts contacts(List<MeetingNoteDocument> ordered) {
        int mails = (int) ordered.stream().filter(MeetingPreparationService::isMail).count();
        String last = ordered.stream().map(MeetingNoteDocument::occurredAt).filter(Objects::nonNull).findFirst().orElse(null);
        return new Contacts(ordered.size() - mails, mails, last);
    }

    /** 지난 미팅 요지: 가장 최근 확정 회의록 한 건의 논의·요청·우려 (LIGHT는 이 사람의 현황·요청). */
    private static List<Line> summary(List<MeetingNoteDocument> ordered, Set<String> personIds) {
        List<Line> lines = new ArrayList<>();
        if (ordered.isEmpty()) return lines;
        MeetingNoteDocument latest = ordered.get(0);
        if (latest.fields() != null) {
            add(lines, "DISCUSSION", latest.fields().discussion(), latest);
            add(lines, "REQUEST", latest.fields().customerRequests(), latest);
            add(lines, "CONCERN", latest.fields().concerns(), latest);
        }
        for (MeetingNoteDocument.PerPerson person : perPerson(latest, personIds)) {
            add(lines, "STATUS", nullable(person.status()), latest);
            add(lines, "REQUEST", nullable(person.request()), latest);
        }
        return lines;
    }

    private static void add(List<Line> lines, String kind, List<MeetingNoteDocument.Item> items, MeetingNoteDocument note) {
        if (items != null) items.forEach(item -> lines.add(new Line(kind, item.text(), source(note, item.evidence()))));
    }

    /** 회의록의 약속과 할 일을 원문 근거로 잇는다. 완료·취소한 약속은 빼고, 이어지는 할 일이 없으면 UNKNOWN. */
    private static List<Promise> openPromises(List<MeetingNoteDocument> ordered, Set<String> personIds,
                                              List<TaskDocument> all, TaskDocument target, LocalDate today) {
        List<Promise> result = new ArrayList<>();
        for (MeetingNoteDocument note : ordered) {
            List<MeetingNoteDocument.Item> items = commitments(note, personIds);
            for (MeetingNoteDocument.Item item : items) {
                boolean onlyOne = items.stream().filter(other -> Objects.equals(other.evidence(), item.evidence())).count() == 1;
                // 사람이 할 일 문장을 고쳐도, 그 근거를 쓰는 약속이 하나뿐이면 같은 약속으로 본다.
                List<TaskDocument> linked = all.stream()
                        .filter(task -> note.noteId().equals(task.noteId()) && Objects.equals(item.evidence(), task.evidence()))
                        .filter(task -> onlyOne || task.content().startsWith(item.text()))
                        .toList();
                if (linked.stream().anyMatch(task -> task.taskId().equals(target.taskId()))) continue;
                String side = item.text().contains(CUSTOMER_SIDE) ? "CUSTOMER" : "OURS";
                String text = item.text().replace(CUSTOMER_SIDE, "").trim();
                Source source = source(note, item.evidence());
                if (linked.isEmpty()) result.add(new Promise(side, text, null, "UNKNOWN", null, source));
                for (TaskDocument task : linked) {
                    if ("DONE".equals(task.status()) || "CANCELLED".equals(task.status())) continue;
                    boolean overdue = task.dueDate() != null && LocalDate.parse(task.dueDate()).isBefore(today);
                    result.add(new Promise(side, text, task.dueDate(), overdue ? "OVERDUE" : "OPEN", task.taskId(), source));
                }
            }
        }
        return result;
    }

    private static List<MeetingNoteDocument.Item> commitments(MeetingNoteDocument note, Set<String> personIds) {
        List<MeetingNoteDocument.Item> items = new ArrayList<>();
        if (note.fields() != null && note.fields().commitments() != null) items.addAll(note.fields().commitments());
        perPerson(note, personIds).forEach(person -> { if (person.followUp() != null) items.add(person.followUp()); });
        return items;
    }

    private static List<Question> questions(List<MeetingNoteDocument> ordered, List<Promise> promises) {
        List<Question> result = new ArrayList<>();
        // 여러 회의록에 같은 문장으로 남은 고객 약속은 한 번만 묻는다 (가장 최근 출처)
        Set<String> asked = new LinkedHashSet<>();
        promises.stream().filter(promise -> "CUSTOMER".equals(promise.side()) && asked.add(promise.text()))
                .forEach(promise -> result.add(new Question("NO_REPLY", promise.text(), promise.source())));
        if (ordered.isEmpty()) return result;
        MeetingNoteDocument latest = ordered.get(0);
        if (latest.fields() != null && latest.fields().concerns() != null)
            latest.fields().concerns().forEach(item ->
                    result.add(new Question("CONCERN", item.text(), source(latest, item.evidence()))));
        if ("FULL".equals(latest.mode()) && latest.missingFields() != null) {
            for (String field : latest.missingFields()) {
                String label = missingLabel(field);
                if (label != null) result.add(new Question("MISSING", label, source(latest, null)));
            }
        }
        return result;
    }

    private static String missingLabel(String field) {
        return switch (field) {
            case "customerRequests" -> "고객 요청";
            case "concerns" -> "우려 사항";
            case "nextContact" -> "다음 일정";
            default -> null;
        };
    }

    private static int openTaskCount(List<TaskDocument> all, TaskDocument target, Set<String> personIds, Set<String> noteIds) {
        return (int) all.stream()
                .filter(task -> "CONFIRMED".equals(task.status()) && !task.taskId().equals(target.taskId()))
                .filter(task -> task.counterpartPersonId() == null
                        ? task.noteId() != null && noteIds.contains(task.noteId())
                        : personIds.contains(task.counterpartPersonId()))
                .count();
    }

    private static List<MeetingNoteDocument.PerPerson> perPerson(MeetingNoteDocument note, Set<String> personIds) {
        if (note.perPerson() == null) return List.of();
        return note.perPerson().stream()
                .filter(person -> person.personId() != null && personIds.contains(person.personId())).toList();
    }

    private static List<MeetingNoteDocument.Item> nullable(MeetingNoteDocument.Item item) {
        return item == null ? List.of() : List.of(item);
    }

    private static boolean isMail(MeetingNoteDocument note) {
        return note.sourceRefs() != null && note.sourceRefs().stream().anyMatch(ref -> "EMAIL".equals(ref.sourceType()));
    }

    private static long noteNumber(String noteId) {
        return noteId != null && noteId.matches("mn_[0-9]{1,18}") ? Long.parseLong(noteId.substring(3)) : 0L;
    }

    private static Source source(MeetingNoteDocument note, String evidence) {
        return new Source(note.noteId(), note.occurredAt(), isMail(note), evidence);
    }
}
