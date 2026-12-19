package com.salesmap.backend.demo.service;

import com.salesmap.backend.demo.entity.DemoWorkspace;
import com.salesmap.backend.demo.repository.DemoWorkspaceRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** DEMO_MODE를 끄고 시작하면 켜 둔 데모 작업공간도 닫는다. 그대로 두면 끌 화면이 없어 가짜 데이터만 보인다. */
@Component
@ConditionalOnProperty(name = "demo.enabled", havingValue = "false", matchIfMissing = true)
public class DemoModeGuard implements ApplicationRunner {

    private final DemoWorkspaceRepository workspaces;
    private final DemoWorkspaceService service;

    public DemoModeGuard(DemoWorkspaceRepository workspaces, DemoWorkspaceService service) {
        this.workspaces = workspaces;
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        workspaces.findAll().stream()
                .filter(DemoWorkspace::isEnabled)
                .map(DemoWorkspace::getOwnerUserId)
                .forEach(service::disable);
    }
}
