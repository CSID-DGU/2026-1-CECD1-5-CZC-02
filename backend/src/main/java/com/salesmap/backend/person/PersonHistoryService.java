package com.salesmap.backend.person;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesmap.backend.minutes.dto.MeetingNoteDocument;
import com.salesmap.backend.minutes.entity.MeetingNote;
import com.salesmap.backend.minutes.entity.MeetingNoteStatus;
import com.salesmap.backend.minutes.repository.MeetingNoteRepository;
import com.salesmap.backend.minutes.service.MeetingNoteService;
import com.salesmap.backend.source.entity.SourceStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

/** B 저장본 읽기만 한다. 이름이나 A 후보를 확정된 미팅 이력으로 추측하지 않는다. */
@Service
public class PersonHistoryService {
    private static final Logger log = LoggerFactory.getLogger(PersonHistoryService.class);
    private final PersonService people;
    private final MeetingNoteRepository notes;
    private final MeetingNoteService meetings;
    private final ObjectMapper mapper;

    public PersonHistoryService(PersonService people, MeetingNoteRepository notes,
            MeetingNoteService meetings, ObjectMapper mapper) {
        this.people=people; this.notes=notes; this.meetings=meetings; this.mapper=mapper;
    }

    @Transactional(readOnly=true)
    public List<MeetingNoteDocument> list(String personId,int page,int size,Long owner) {
        people.get(personId,owner); // 권한/ID 검사 먼저. 타 사용자 대장의 존재 여부도 숨긴다.
        if(page<0 || page>1000000 || size<1 || size>100)
            throw new IllegalArgumentException("page는 0~1000000, size는 1~100이어야 합니다.");
        Set<String> personIds=people.historyIds(personId,owner);
        return confirmed(owner)
                .filter(n -> matchesPerson(n,personIds))
                .sorted(Comparator.comparing(MeetingNote::getOccurredAt,
                        Comparator.nullsLast(Comparator.reverseOrder())).thenComparing(MeetingNote::getId,Comparator.reverseOrder()))
                .skip((long)page*size).limit(size)
                .map(n -> meetings.getMeetingNote("mn_"+n.getId(),owner).meetingNote()).toList();
    }

    /**
     * 사람별로 확정한 회의록 중 가장 늦은 미팅일. 회의록이 없는 사람은 결과에 없다.
     * 미팅 시각을 비워 둔 회의록은 기록한 날을 쓴다. 키는 합치기 전 원래 personId다.
     */
    @Transactional(readOnly=true)
    public Map<String,LocalDate> lastMeetingDates(Long owner) {
        Map<String,LocalDate> dates=new HashMap<>();
        confirmed(owner).forEach(note -> {
            LocalDateTime met=note.getOccurredAt()!=null ? note.getOccurredAt() : note.getCreatedAt();
            if(met==null) return;
            for(String personId:personIds(note)) dates.merge(personId,met.toLocalDate(),(a,b) -> a.isAfter(b) ? a : b);
        });
        return dates;
    }

    private Stream<MeetingNote> confirmed(Long owner) {
        return notes.findByUserId(owner).stream()
                .filter(n -> n.getUser().getId().equals(owner) && n.getSource().getUser().getId().equals(owner))
                .filter(n -> !n.isArchived() && n.getStatus()==MeetingNoteStatus.CONFIRMED
                        && n.getSource().getStatus()!=SourceStatus.DELETED);
    }

    private boolean matchesPerson(MeetingNote note,Set<String> personIds) {
        return personIds(note).stream().anyMatch(personIds::contains);
    }

    /** 회의록에 연결된 사람 ID. 두 배열 중 하나라도 깨졌으면 그 회의록은 건너뛴다. */
    private Set<String> personIds(MeetingNote note) {
        try {
            Set<String> ids=new HashSet<>();
            collect(note.getParticipantsJson(),ids);
            collect(note.getPerPersonJson(),ids);
            return ids;
        } catch(JsonProcessingException | IllegalArgumentException error) {
            // 원문 JSON·인물 단서·예외 메시지를 로그에 복사하지 않는다.
            log.warn("사람별 이력에서 인물 연결 JSON이 잘못된 회의록을 건너뜁니다. noteId=mn_{}",note.getId());
            return Set.of();
        }
    }

    private void collect(String json,Set<String> ids) throws JsonProcessingException {
        if(json==null) return;
        JsonNode rows=mapper.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(json);
        if(rows==null || !rows.isArray()) throw new IllegalArgumentException();
        for(JsonNode row:rows) {
            if(!row.isObject()) throw new IllegalArgumentException();
            JsonNode id=row.get("personId");
            if(id!=null && !id.isNull() && !id.isTextual()) throw new IllegalArgumentException();
            if(id!=null && id.isTextual()) ids.add(id.textValue());
        }
    }
}
