package com.salesmap.backend.contactgap;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface ContactAlertDeliveryRepository extends JpaRepository<ContactAlertDelivery, Long> {

    List<ContactAlertDelivery> findByRecipientAndPersonIdIn(String recipient, List<String> personIds);

    boolean existsByRecipientAndSentOn(String recipient, LocalDate sentOn);
}
