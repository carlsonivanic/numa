package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.TaxDeadlineService;
import com.artivisi.accountingfinance.service.numa.NumaInsights;
import com.artivisi.accountingfinance.service.numa.NumaReports;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/** Reports, insights, bank matching list, tax overview and search. */
@RestController
@RequestMapping("/api/numa")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaInsightsController {

    public record Completion(@NotNull @Min(2000) @Max(2100) Integer year, @NotNull @Min(1) @Max(12) Integer month,
                             @NotNull LocalDate completedDate, @Size(max = 100) String referenceNumber, String notes) {}

    private final NumaReports reports;
    private final NumaInsights insights;
    private final TaxDeadlineService taxDeadlineService;

    @GetMapping("/reports/{type:profit-loss|cash-flow}")
    @PreAuthorize("hasAuthority('REPORT_VIEW')")
    public NumaReports.Report periodReport(@PathVariable String type,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "NONE") NumaReports.Compare compare) {
        return "cash-flow".equals(type) ? reports.cashFlow(from, to, compare) : reports.profitLoss(from, to, compare);
    }

    @GetMapping("/reports/{type:balance-sheet|trial-balance}")
    @PreAuthorize("hasAuthority('REPORT_VIEW')")
    public NumaReports.Report dateReport(@PathVariable String type,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf,
            @RequestParam(defaultValue = "NONE") NumaReports.Compare compare) {
        return "trial-balance".equals(type) ? reports.trialBalance(asOf, compare) : reports.balanceSheet(asOf, compare);
    }

    @GetMapping("/insights/overview")
    @PreAuthorize("hasAuthority('REPORT_VIEW')")
    public NumaInsights.Overview overview(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return insights.overview(from, to);
    }

    @GetMapping("/bank-matching")
    @PreAuthorize("hasAuthority('BANK_RECONCILIATION_VIEW')")
    public List<NumaInsights.BankMatching> bankMatching() {
        return insights.bankMatching();
    }

    @GetMapping("/taxes/overview")
    @PreAuthorize("hasAuthority('TAX_REPORT_VIEW')")
    public NumaInsights.Taxes taxes(@RequestParam int year) {
        return insights.taxes(year);
    }

    @PostMapping("/taxes/deadlines/{id}/complete")
    @PreAuthorize("hasAuthority('" + Permission.TAX_CALENDAR_MANAGE + "')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void complete(@PathVariable UUID id, @Valid @RequestBody Completion request) {
        taxDeadlineService.markAsCompleted(id, request.year(), request.month(), request.completedDate(),
                request.referenceNumber(), request.notes());
    }

    @DeleteMapping("/taxes/completions/{id}")
    @PreAuthorize("hasAuthority('" + Permission.TAX_CALENDAR_MANAGE + "')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void undo(@PathVariable UUID id) {
        taxDeadlineService.removeCompletion(id);
    }

    @GetMapping("/search")
    @PreAuthorize("isAuthenticated()")
    public List<NumaInsights.Hit> search(@RequestParam(defaultValue = "") String q, Authentication auth) {
        return insights.search(q, auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet()));
    }
}
