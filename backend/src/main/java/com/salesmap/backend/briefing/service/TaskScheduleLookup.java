package com.salesmap.backend.briefing.service;

import com.salesmap.backend.schedule.entity.Schedule;
import com.salesmap.backend.schedule.repository.ScheduleRepository;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 할 일로 만든 일정. 할 일에는 날짜만 있어 시각은 일정을 만든 경우에만 안다. */
@Component
public class TaskScheduleLookup {
    private static final Pattern MARKER = Pattern.compile("^\\[SALESMAP_TASK:(t_[0-9]+)\\]");
    private static final DateTimeFormatter FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    /** onCalendar: 구글 캘린더에 실제로 올라갔는지. 앱에만 저장된 일정은 false. */
    public record Slot(String at, boolean onCalendar) {
        static final Slot NONE = new Slot(null, false);
    }

    private final ScheduleRepository schedules;

    public TaskScheduleLookup(ScheduleRepository schedules) {
        this.schedules = schedules;
    }

    public Slot find(String taskId, Long owner) {
        return all(owner).getOrDefault(taskId, Slot.NONE);
    }

    public Map<String, Slot> all(Long owner) {
        Map<String, Slot> result = new LinkedHashMap<>();
        for (Schedule schedule : schedules.findByUserId(owner)) {
            if (!schedule.isActive() || schedule.getMemo() == null || schedule.getScheduleDateTime() == null) continue;
            Matcher matcher = MARKER.matcher(schedule.getMemo());
            if (matcher.find())
                result.put(matcher.group(1), new Slot(schedule.getScheduleDateTime().format(FORMAT), schedule.hasGoogleCalendarEvent()));
        }
        return result;
    }
}
