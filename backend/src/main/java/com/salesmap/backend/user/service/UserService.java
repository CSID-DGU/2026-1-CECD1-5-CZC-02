package com.salesmap.backend.user.service;

import com.salesmap.backend.user.dto.UserResponse;
import com.salesmap.backend.user.entity.User;
import com.salesmap.backend.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.NoSuchElementException;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public UserResponse getUser(Long id, Long authenticatedUserId) {
        // 다른 사람의 이메일·이름이 보이지 않게 본인만 조회한다.
        if (!id.equals(authenticatedUserId)) {
            throw new AccessDeniedException("본인 정보만 볼 수 있습니다.");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("사용자를 찾을 수 없습니다."));

        return UserResponse.from(user);
    }
}
