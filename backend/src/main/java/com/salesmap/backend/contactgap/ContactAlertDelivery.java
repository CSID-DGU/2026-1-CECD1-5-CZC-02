package com.salesmap.backend.contactgap;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDate;

/**
 * 한 사람에게 알린 고객 한 건. 같은 고객·단계는 받는 사람마다 한 번만 보낸다.
 * 새로 만나면 base_date가 바뀌므로 처음부터 다시 센다.
 */
@Entity
@Table(name = "contact_alert_deliveries", uniqueConstraints = @UniqueConstraint(
        name = "uk_contact_alert_delivery", columnNames = {"person_id", "stage", "base_date", "recipient"}))
public class ContactAlertDelivery {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // 인물 대장의 "p_<번호>". 번호는 사용자와 상관없이 하나뿐이다
    @Column(name = "person_id", nullable = false, length = 30)
    private String personId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ContactGapStage stage;

    @Column(name = "base_date", nullable = false)
    private LocalDate baseDate;

    @Column(nullable = false, length = 255)
    private String recipient;

    @Column(name = "sent_on", nullable = false)
    private LocalDate sentOn;

    protected ContactAlertDelivery() {
    }

    ContactAlertDelivery(ContactGap gap, String recipient, LocalDate sentOn) {
        this.personId = gap.personId();
        this.stage = gap.stage();
        this.baseDate = gap.baseDate();
        this.recipient = recipient;
        this.sentOn = sentOn;
    }

    boolean covers(ContactGap gap) {
        return personId.equals(gap.personId()) && stage == gap.stage() && baseDate.equals(gap.baseDate());
    }
}
