package com.salesmap.backend.salesmap.service;

import com.salesmap.backend.analysis.entity.Analysis;
import com.salesmap.backend.analysis.repository.AnalysisRepository;
import com.salesmap.backend.analysis.service.AnalysisService;
import com.salesmap.backend.calendar.dto.GoogleCalendarEventResponse;
import com.salesmap.backend.calendar.service.GoogleCalendarEventService;
import com.salesmap.backend.customer.service.CustomerTimelineService;
import com.salesmap.backend.schedule.entity.Schedule;
import com.salesmap.backend.schedule.entity.ScheduleDeletionAudit;
import com.salesmap.backend.schedule.repository.ScheduleDeletionAuditRepository;
import com.salesmap.backend.schedule.repository.ScheduleRepository;
import com.salesmap.backend.schedule.service.ScheduleConflictService;
import com.salesmap.backend.salesmap.dto.SalesmapRegisterRequest;
import com.salesmap.backend.salesmap.dto.SalesmapRegisterResponse;
import com.salesmap.backend.salesmap.entity.SalesmapRecord;
import com.salesmap.backend.salesmap.entity.SalesmapRecordStatus;
import com.salesmap.backend.salesmap.repository.SalesmapRecordRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * 메일 분석 결과를 승인해 일정으로 등록·변경·취소한다. 외부로 나가는 것은 Google Calendar 하나이고,
 * Salesmap에는 그쪽에서 켠 캘린더 연동으로 반영된다 (직접 쓰는 API는 없다).
 */
@Service
public class SalesmapService {

    private final SalesmapRecordRepository salesmapRecordRepository;
    private final AnalysisRepository analysisRepository;
    private final AnalysisService analysisService;
    private final GoogleCalendarEventService googleCalendarEventService;
    private final ScheduleRepository scheduleRepository;
    private final ScheduleDeletionAuditRepository deletionAudits;
    private final ScheduleConflictService scheduleConflictService;
    private final CustomerTimelineService customerTimelineService;

    public SalesmapService(
            SalesmapRecordRepository salesmapRecordRepository,
            AnalysisRepository analysisRepository,
            AnalysisService analysisService,
            GoogleCalendarEventService googleCalendarEventService,
            ScheduleRepository scheduleRepository,
            ScheduleDeletionAuditRepository deletionAudits,
            ScheduleConflictService scheduleConflictService,
            CustomerTimelineService customerTimelineService
    ) {
        this.salesmapRecordRepository = salesmapRecordRepository;
        this.analysisRepository = analysisRepository;
        this.analysisService = analysisService;
        this.googleCalendarEventService = googleCalendarEventService;
        this.scheduleRepository = scheduleRepository;
        this.deletionAudits = deletionAudits;
        this.scheduleConflictService = scheduleConflictService;
        this.customerTimelineService = customerTimelineService;
    }

    @Transactional
    public SalesmapRegisterResponse register(SalesmapRegisterRequest request, Long authenticatedUserId) {
        Analysis analysis = analysisRepository.findById(request.analysisId())
                .orElseThrow(() -> new NoSuchElementException("분석 결과를 찾을 수 없습니다."));
        validateAnalysisOwnership(analysis, authenticatedUserId);

        scheduleConflictService.validateBeforeRegister(analysis, authenticatedUserId, request.forceEnabled());

        analysisService.approve(analysis);
        Schedule approvedSchedule = analysisService.applyApprovedScheduleAction(analysis, authenticatedUserId);
        GoogleCalendarEventResponse calendarEvent = syncCalendarByAction(analysis, approvedSchedule, authenticatedUserId);

        SalesmapRecord record = new SalesmapRecord(
                analysis,
                calendarEvent == null ? null : calendarEvent.id(),
                null,
                calendarPayload(calendarEvent),
                SalesmapRecordStatus.REGISTERED,
                LocalDateTime.now()
        );

        SalesmapRecord savedRecord = salesmapRecordRepository.save(record);
        Schedule timelineSchedule = "CANCEL".equals(analysis.getActionType()) ? null : approvedSchedule;
        customerTimelineService.recordSalesmapRegistered(savedRecord, timelineSchedule);

        return SalesmapRegisterResponse.from(savedRecord);
    }

    @Transactional(readOnly = true)
    public List<SalesmapRegisterResponse> getRecordsByAnalysis(Long analysisId, Long authenticatedUserId) {
        Analysis analysis = analysisRepository.findById(analysisId)
                .orElseThrow(() -> new NoSuchElementException("분석 결과를 찾을 수 없습니다."));
        validateAnalysisOwnership(analysis, authenticatedUserId);

        return salesmapRecordRepository.findByAnalysisId(analysisId).stream()
                .map(SalesmapRegisterResponse::from)
                .toList();
    }

    private void validateAnalysisOwnership(Analysis analysis, Long authenticatedUserId) {
        if (!analysis.getSource().getUser().getId().equals(authenticatedUserId)) {
            throw new AccessDeniedException("해당 분석 결과에 접근할 권한이 없습니다.");
        }
    }

    private GoogleCalendarEventResponse syncCalendarByAction(
            Analysis analysis,
            Schedule approvedSchedule,
            Long authenticatedUserId
    ) {
        if (approvedSchedule == null) {
            return null;
        }

        if ("CANCEL".equals(analysis.getActionType())) {
            googleCalendarEventService.deleteEventForSchedule(approvedSchedule, authenticatedUserId);
            customerTimelineService.unlinkScheduleReferences(approvedSchedule.getId());
            deletionAudits.save(new ScheduleDeletionAudit(
                    approvedSchedule.getId(),
                    authenticatedUserId,
                    LocalDateTime.now(ZoneId.of("Asia/Seoul")),
                    approvedSchedule.getTitle()
            ));
            scheduleRepository.delete(approvedSchedule);
            return null;
        }

        if ("UPDATE".equals(analysis.getActionType())) {
            return googleCalendarEventService.updateEventForSchedule(approvedSchedule, authenticatedUserId);
        }

        GoogleCalendarEventResponse calendarEvent = googleCalendarEventService.createEventForApprovedSchedule(
                analysis,
                approvedSchedule,
                authenticatedUserId
        );
        if (calendarEvent != null && calendarEvent.id() != null) {
            approvedSchedule.linkGoogleCalendarEvent(calendarEvent.id());
        }

        return calendarEvent;
    }

    /** Google Calendar에 실제로 등록·변경한 결과만 남긴다. 캘린더를 쓰지 않았으면 null. */
    private String calendarPayload(GoogleCalendarEventResponse calendarEvent) {
        if (calendarEvent == null) {
            return null;
        }

        return String.format(
                "{\"googleCalendarEventId\":\"%s\",\"googleCalendarStatus\":\"%s\",\"googleCalendarHtmlLink\":\"%s\"}",
                nullToEmpty(calendarEvent.id()),
                nullToEmpty(calendarEvent.status()),
                nullToEmpty(calendarEvent.htmlLink())
        );
    }

    private String nullToEmpty(String value) {
        return value == null ? "" : value.replace("\"", "\\\"");
    }
}
