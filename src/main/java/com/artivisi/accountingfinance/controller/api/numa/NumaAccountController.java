package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.service.numa.NumaAccounts;
import com.artivisi.accountingfinance.service.numa.NumaPage;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/numa/accounts")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaAccountController {

    private final NumaAccounts accounts;

    @GetMapping
    @PreAuthorize("hasAuthority('ACCOUNT_VIEW')")
    public List<NumaAccounts.Account> list(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return accounts.list(asOf);
    }

    @GetMapping("/{id}/overview")
    @PreAuthorize("hasAuthority('ACCOUNT_VIEW') and hasAuthority('REPORT_VIEW')")
    public NumaAccounts.Overview overview(@PathVariable UUID id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) NumaAccounts.Grain grain) {
        return accounts.overview(id, from, to, grain);
    }

    @GetMapping("/{id}/entries")
    @PreAuthorize("hasAuthority('ACCOUNT_VIEW') and hasAuthority('REPORT_VIEW')")
    public NumaPage<NumaAccounts.Entry> entries(@PathVariable UUID id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID counterAccountId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return accounts.entries(id, from, to, q, counterAccountId, page, size);
    }
}
