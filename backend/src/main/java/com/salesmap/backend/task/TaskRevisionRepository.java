package com.salesmap.backend.task;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TaskRevisionRepository extends JpaRepository<TaskRevision, Long> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select r from TaskRevision r where r.id = :id")
    java.util.Optional<TaskRevision> lockById(@org.springframework.data.repository.query.Param("id") Long id);
    @org.springframework.data.jpa.repository.Query("select r.id from TaskRevision r where r.id > :after order by r.id")
    List<Long> findIdsAfter(@org.springframework.data.repository.query.Param("after") Long after,
                            org.springframework.data.domain.Pageable pageable);
    List<TaskRevision> findByOwnerIdOrderByIdAsc(Long ownerId);
}
