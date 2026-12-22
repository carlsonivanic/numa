package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.service.numa.NumaTransactions;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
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
@RequestMapping("/api/numa/transactions")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaTransactionController {

    private final NumaTransactions transactions;

    @GetMapping
    @PreAuthorize("hasAuthority('TRANSACTION_VIEW')")
    public NumaTransactions.Result list(@RequestParam(required = false) String q,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String direction,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return transactions.list(new NumaTransactions.Filter(q, from, to, accountId, categoryId, status, direction),
                page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('TRANSACTION_VIEW')")
    public NumaTransactions.Detail detail(@PathVariable UUID id) {
        return transactions.detail(id);
    }
}
