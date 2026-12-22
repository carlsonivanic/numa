package com.artivisi.accountingfinance.controller;

import com.artivisi.accountingfinance.util.UiLabels;
import com.artivisi.accountingfinance.service.CloseCheckService.CheckResult;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.regex.Pattern;

/** English display text for close checks. The service text stays Indonesian because the REST API returns it. */
@Component
public class CloseCheckText {

    private final UiLabels ui = new UiLabels();

    private static final Pattern ISO_DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern MONTHS = Pattern.compile("Batas (\\d+) bulan");

    public String message(CheckResult check) {
        String text = check.message();
        if (text == null) {
            return null;
        }
        var dates = ISO_DATE.matcher(text).results().map(m -> date(m.group())).toList();
        return switch (check.code()) {
            case TAX_CREDIT_UNCLEARED -> switch (check.status()) {
                case ERROR -> "No account has the role Tax credit. Set the role in the chart of accounts.";
                case NOT_APPLICABLE -> "The annual PPh Badan return of last year is not recorded as filed on " + dates.getFirst() + ".";
                default -> "The annual PPh Badan return of last year was filed on " + dates.getFirst() + ".";
            };
            case CLEARING_NOT_CREDITED -> "No account has the role Clearing account.";
            case LIABILITY_UNMOVED -> {
                var months = MONTHS.matcher(text);
                yield months.find()
                        ? "Limit: " + months.group(1) + " months with no movement, on " + dates.getFirst() + "."
                        : "The alert rule for debt with no movement is not set correctly.";
            }
            case INVOICE_NOT_IN_RECEIVABLES -> "The receivable account is not set in company settings.";
            default -> text;
        };
    }

    public String finding(String description) {
        return ISO_DATE.matcher(description).replaceAll(m -> date(m.group()))
                .replace("Saldo akhir ", "End balance ")
                .replace(", dikompensasikan ", ", offset ")
                .replace("tanpa mutasi pengurang dalam periode", "with no reducing entry in the period")
                .replaceFirst("^Saldo per ", "Balance on ")
                .replaceFirst("^Mutasi terakhir ", "Last movement ")
                .replace(", tercatat di piutang ", ", booked as receivable ")
                .replace(" tanggal ", " dated ")
                .replaceFirst("^Faktur pajak ", "Faktur ")
                .replaceFirst("^Tagihan vendor ", "Vendor bill ")
                .replace("rekening koran pemegang saham/direksi", "shareholder or director current account")
                .replace("bukan rekening bank perusahaan yang terdaftar", "not a listed company bank account")
                .replaceAll("^(.*) ke (\\S+ .*: (?:shareholder|not a listed).*)$", "$1 to $2");
    }

    private String date(String iso) {
        return ui.date(LocalDate.parse(iso));
    }
}
