package com.artivisi.accountingfinance.controller;

import com.artivisi.accountingfinance.service.CloseCheckService.CheckResult;
import com.artivisi.accountingfinance.util.UiLabels;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.regex.Pattern;

/** Close check text for the page: the ISO dates of the service text (also in the REST API) in the display format. */
@Component
public class CloseCheckText {

    private static final Pattern ISO_DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

    private final UiLabels ui = new UiLabels();

    public String message(CheckResult check) {
        return check.message() == null ? null : finding(check.message());
    }

    public String finding(String description) {
        return ISO_DATE.matcher(description).replaceAll(m -> ui.date(LocalDate.parse(m.group())));
    }
}
