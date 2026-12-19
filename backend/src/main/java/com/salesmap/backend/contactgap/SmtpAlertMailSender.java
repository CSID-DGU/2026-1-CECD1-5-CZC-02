package com.salesmap.backend.contactgap;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.Properties;

/** 회사 메일 서버(SMTP)로 사내 알림을 보낸다. 계정은 서버 설정 파일에만 두고 화면·DB에는 남기지 않는다. */
@Component
public class SmtpAlertMailSender implements AlertMailSender {

    private static final String TIMEOUT_MS = "10000";

    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    private final String from;
    private final boolean configured;

    public SmtpAlertMailSender(
            @Value("${alert.mail.host:}") String host,
            @Value("${alert.mail.port:587}") int port,
            @Value("${alert.mail.username:}") String username,
            @Value("${alert.mail.password:}") String password,
            @Value("${alert.mail.from:}") String from,
            @Value("${alert.mail.security:starttls}") String security
    ) {
        this.from = from.isBlank() ? username : from;
        this.configured = !host.isBlank() && !this.from.isBlank();
        sender.setHost(host);
        sender.setPort(port);
        sender.setDefaultEncoding("UTF-8");

        Properties properties = sender.getJavaMailProperties();
        if (!username.isBlank()) {
            sender.setUsername(username);
            sender.setPassword(password);
            properties.put("mail.smtp.auth", "true");
        }
        switch (security.trim().toLowerCase(Locale.ROOT)) {
            case "starttls" -> {
                properties.put("mail.smtp.starttls.enable", "true");
                // 암호화하지 못하면 계정을 평문으로 보내지 않고 실패한다
                properties.put("mail.smtp.starttls.required", "true");
            }
            case "ssl" -> properties.put("mail.smtp.ssl.enable", "true");
            case "none" -> {
            }
            default -> throw new IllegalStateException("MAIL_SECURITY는 starttls, ssl, none 중 하나여야 합니다.");
        }
        properties.put("mail.smtp.ssl.checkserveridentity", "true");
        properties.put("mail.smtp.connectiontimeout", TIMEOUT_MS);
        properties.put("mail.smtp.timeout", TIMEOUT_MS);
        properties.put("mail.smtp.writetimeout", TIMEOUT_MS);
    }

    @Override
    public boolean configured() {
        return configured;
    }

    @Override
    public void send(String to, String subject, String body) {
        MimeMessage message = sender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body);
        } catch (MessagingException exception) {
            throw new MailPreparationException("알림 메일을 만들 수 없습니다.", exception);
        }
        sender.send(message);
    }
}
