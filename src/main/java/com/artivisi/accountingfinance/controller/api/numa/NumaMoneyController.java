package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.service.numa.NumaBooks;
import com.artivisi.accountingfinance.service.numa.NumaTransactions;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/numa/money")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaMoneyController {

    private final NumaBooks books;
    private final NumaTransactions transactions;

    @PostMapping
    @PreAuthorize("hasAuthority('TRANSACTION_CREATE')")
    public NumaTransactions.Row create(@Valid @RequestBody NumaBooks.MoneyRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        return transactions.row(books.createMoney(request, idempotencyKey));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('TRANSACTION_CREATE') or hasAuthority('TRANSACTION_EDIT')")
    public NumaTransactions.Row update(@PathVariable UUID id, @Valid @RequestBody NumaBooks.MoneyRequest request) {
        return transactions.row(books.updateMoney(id, request));
    }
}
