package com.salesmap.backend.user.repository;

import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.entity.UserStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    List<User> findByAutoPipelineEnabledTrueAndStatus(UserStatus status);

    List<User> findByStatusOrderByIdAsc(UserStatus status);

    boolean existsByRoleAndStatus(String role, UserStatus status);

    long countByRoleAndStatus(String role, UserStatus status);
}
