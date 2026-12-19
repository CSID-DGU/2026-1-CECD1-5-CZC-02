package com.salesmap.backend.global.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * 빌드한 화면(frontend/dist)을 백엔드가 함께 내보낸다. 주소 하나(8080)로 화면과 API를 모두 쓴다.
 * 폴더가 없으면 아무것도 하지 않는다 (개발할 때 npm run dev로 따로 띄우는 경우).
 */
@Configuration
public class FrontendConfig implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(FrontendConfig.class);

    private final Path dist;

    public FrontendConfig(@Value("${frontend.dist-path}") String distPath) {
        this.dist = Path.of(distPath).toAbsolutePath().normalize();
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        if (available()) {
            registry.addViewController("/").setViewName("forward:/index.html");
        }
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        if (!available()) {
            log.info("화면 파일이 없어 API만 제공합니다. path={}", dist);
            return;
        }
        String root = dist.toUri().toString();
        // 파일 이름에 내용 해시가 붙어 바뀌면 이름도 바뀐다
        registry.addResourceHandler("/assets/**")
                .addResourceLocations(root + "assets/")
                .setCacheControl(CacheControl.maxAge(java.time.Duration.ofDays(30)).cachePublic());
        registry.addResourceHandler("/**")
                .addResourceLocations(root)
                .setCacheControl(CacheControl.noCache())
                .resourceChain(false)
                .addResolver(new SinglePageResolver());
    }

    private boolean available() {
        return Files.isRegularFile(dist.resolve("index.html"));
    }

    /** /tasks처럼 화면 안에서만 쓰는 주소로 바로 들어와도 index.html을 준다. 없는 API·파일은 404로 둔다. */
    static class SinglePageResolver extends PathResourceResolver {
        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            Resource resource = super.getResource(resourcePath, location);
            if (resource != null) {
                return resource;
            }
            boolean notPage = resourcePath.startsWith("api/") || resourcePath.startsWith("v3/")
                    || resourcePath.startsWith("swagger-ui") || resourcePath.contains(".");
            return notPage ? null : super.getResource("index.html", location);
        }
    }
}
