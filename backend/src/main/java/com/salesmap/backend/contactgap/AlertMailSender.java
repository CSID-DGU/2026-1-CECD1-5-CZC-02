package com.salesmap.backend.contactgap;

/** 사내 알림 메일을 내보내는 자리. 고객에게 보내는 메일에는 쓰지 않는다. */
public interface AlertMailSender {

    /** 메일 서버 설정이 있는지. 없으면 앱 안에서만 알린다. */
    boolean configured();

    /** @throws org.springframework.mail.MailException 보내지 못했을 때 */
    void send(String to, String subject, String body);
}
