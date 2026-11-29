package com.salesmap.backend.briefing.service;

import com.salesmap.backend.schedule.entity.Schedule;
import com.salesmap.backend.schedule.repository.ScheduleRepository;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 할 일로 등록한 일정의 시각. 할 일에는 날짜만 있어 시각은 캘린더에 등록한 경우에만 안다. */
@Component
public class TaskScheduleLookup {
    private static final Pattern MARKER = Pattern.compile("^\\[SALESMAP_TASK:(t_[0-9]+)\\]");
    private static final DateTimeFormatter FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private final ScheduleRepository schedules;

    public TaskScheduleLookup(ScheduleRepository schedules) {
        this.schedules = schedules;
    }

    public String meetingAt(String taskId, Long owner) {
        return all(owner).get(taskId);
    }

    public Map<String, String> all(Long owner) {
        Map<String, String> result = new LinkedHashMap<>();
        for (Schedule schedule : schedules.findByUserId(owner)) {
            if (!schedule.isActive() || schedule.getMemo() == null || schedule.getScheduleDateTime() == null) continue;
            Matcher matcher = MARKER.matcher(schedule.getMemo());
            if (matcher.find()) result.put(matcher.group(1), schedule.getScheduleDateTime().format(FORMAT));
        }
        return result;
    }
}
