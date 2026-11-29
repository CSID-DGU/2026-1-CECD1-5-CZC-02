package com.salesmap.backend.briefing.service;

import com.salesmap.backend.briefing.dto.MorningBriefingResponse;
import com.salesmap.backend.briefing.dto.TodayBriefingResponse;
import com.salesmap.backend.person.PersonService;
import com.salesmap.backend.task.TaskDocument;
import com.salesmap.backend.task.TaskService;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;

@Service
public class BriefingService {
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final Set<String> MEETING_TYPES = Set.of("MEETING_PREP", "VISIT_PREP", "RENEWAL_INTERVIEW");

    private final TaskService tasks;
    private final PersonService people;
    private final TaskScheduleLookup schedules;
    private final PreparationRules rules;

    public BriefingService(TaskService tasks, PersonService people, TaskScheduleLookup schedules, PreparationRules rules) {
        this.tasks = tasks;
        this.people = people;
        this.schedules = schedules;
        this.rules = rules;
    }

    // 트랜잭션을 걸지 않는다: 찾을 수 없는 상대 이름 하나 때문에 브리핑 전체가 롤백되면 안 된다.
    public MorningBriefingResponse morning(Long ownerUserId, LocalDate date) {
        requireInputs(ownerUserId, date);
        return bundle(ownerUserId, date, confirmed(range(date, date.plusDays(1))));
    }

    public MorningBriefingResponse preparation(Long ownerUserId, LocalDate date) {
        requireInputs(ownerUserId, date);
        LocalDate tomorrow = date.plusDays(1);
        return bundle(ownerUserId, date, confirmed(range(tomorrow, tomorrow)));
    }

    public TodayBriefingResponse today(Long ownerUserId, LocalDate date) {
        requireInputs(ownerUserId, date);
        List<TaskDocument> all = tasks.listReadable(ownerUserId);
        Lookup lookup = new Lookup(ownerUserId);
        LocalDate tomorrow = date.plusDays(1);
        return new TodayBriefingResponse(
                date,
                LocalDateTime.now(KST).withNano(0),
                true,
                collect(all, confirmed(range(date, date)), lookup),
                collect(all, confirmed(task -> dueDate(task) != null && dueDate(task).isBefore(date)), lookup),
                collect(all, task -> "DRAFT".equals(task.status()), lookup),
                collect(all, confirmed(range(tomorrow, tomorrow)), lookup)
        );
    }

    public MorningBriefingResponse confirmedTasks(Long ownerUserId, LocalDate date) {
        requireInputs(ownerUserId, date);
        return bundle(ownerUserId, date, confirmed(task -> true));
    }

    private static void requireInputs(Long ownerUserId, LocalDate date) {
        Objects.requireNonNull(ownerUserId, "owner user id is required");
        Objects.requireNonNull(date, "briefing date is required");
    }

    private MorningBriefingResponse bundle(Long owner, LocalDate date, Predicate<TaskDocument> condition) {
        return new MorningBriefingResponse(date, LocalDateTime.now(KST).withNano(0), true,
                collect(tasks.listReadable(owner), condition, new Lookup(owner)));
    }

    private static Predicate<TaskDocument> confirmed(Predicate<TaskDocument> condition) {
        return task -> "CONFIRMED".equals(task.status()) && condition.test(task);
    }

    private static Predicate<TaskDocument> range(LocalDate start, LocalDate end) {
        return task -> {
            LocalDate due = dueDate(task);
            return due != null && !due.isBefore(start) && !due.isAfter(end);
        };
    }

    private static LocalDate dueDate(TaskDocument task) {
        return task.dueDate() == null ? null : LocalDate.parse(task.dueDate());
    }

    private List<MorningBriefingResponse.BriefingItem> collect(List<TaskDocument> all, Predicate<TaskDocument> condition,
                                                               Lookup lookup) {
        return all.stream()
                .filter(condition)
                .map(task -> new MorningBriefingResponse.BriefingItem(
                        task.taskId(), task.taskType(), task.content(), task.dueDate(), task.evidence(),
                        rules.items(task), task.noteId(), task.counterpartPersonId(),
                        lookup.name(task.counterpartPersonId()), lookup.slot(task.taskId()).at(),
                        lookup.slot(task.taskId()).onCalendar(), MEETING_TYPES.contains(task.taskType())))
                .toList();
    }

    /** 요청 한 번 동안 쓰는 이름·시각 조회. 같은 사람을 여러 번 읽지 않는다. */
    private final class Lookup {
        private final Long owner;
        private final Map<String, String> names = new HashMap<>();
        private Map<String, TaskScheduleLookup.Slot> times;

        private Lookup(Long owner) {
            this.owner = owner;
        }

        private String name(String personId) {
            if (personId == null) return null;
            if (!names.containsKey(personId)) names.put(personId, find(personId));
            return names.get(personId);
        }

        private String find(String personId) {
            try {
                return people.get(personId, owner).name();
            } catch (NoSuchElementException | IllegalArgumentException | IllegalStateException exception) {
                return null;
            }
        }

        private TaskScheduleLookup.Slot slot(String taskId) {
            if (times == null) times = schedules.all(owner);
            return times.getOrDefault(taskId, TaskScheduleLookup.Slot.NONE);
        }
    }
}
