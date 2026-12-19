package com.salesmap.backend.global.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 예전 버전 DB를 이어 쓸 때 ddl-auto=update가 바꿔 주지 않는 것만 고친다.
 * 계정 토큰 칸은 255바이트(tinytext)였는데 암호화하면 더 길어져 저장에 실패한다.
 */
@Component
public class SchemaUpgradeRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaUpgradeRunner.class);

    private final JdbcTemplate jdbc;

    public SchemaUpgradeRunner(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        for (String column : List.of("access_token", "refresh_token")) {
            List<String> types = jdbc.queryForList(
                    "select data_type from information_schema.columns "
                            + "where table_schema = database() and table_name = 'integrations' and column_name = ?",
                    String.class, column);
            if (!types.isEmpty() && !"longtext".equalsIgnoreCase(types.get(0))) {
                jdbc.execute("alter table integrations modify " + column + " longtext not null");
                log.info("integrations.{} 칸을 longtext로 넓혔습니다.", column);
            }
        }
    }
}
