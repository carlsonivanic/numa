package com.artivisi.accountingfinance.scheduler;

import com.artivisi.accountingfinance.service.QuotationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.ZoneId;

@Component
@RequiredArgsConstructor
@Slf4j
public class QuotationExpiryScheduler {

    private final QuotationService quotationService;

    @Scheduled(cron = "${app.quotation.expiry-schedule:0 15 0 * * *}")
    public void expireOverdue() {
        try {
            int expired = quotationService.expireOverdue(LocalDate.now(ZoneId.systemDefault()));
            log.info("Quotation expiry completed: {} quotations expired", expired);
        } catch (Exception e) {
            log.error("Quotation expiry failed", e);
        }
    }
}
