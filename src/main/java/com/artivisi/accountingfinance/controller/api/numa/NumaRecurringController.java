package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.enums.RecurringStatus;
import com.artivisi.accountingfinance.service.RecurringTransactionService;
import com.artivisi.accountingfinance.service.numa.NumaPage;
import com.artivisi.accountingfinance.service.numa.NumaRecurring;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.UUID;

@RestController
@RequestMapping("/api/numa/recurring")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('RECURRING_VIEW')")
public class NumaRecurringController {

    private final NumaRecurring numa;
    private final RecurringTransactionService service;

    @GetMapping
    public NumaPage<NumaRecurring.Row> list(@RequestParam(required = false) RecurringStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return numa.list(status, page, size);
    }

    @GetMapping("/{id}")
    public NumaRecurring.Detail detail(@PathVariable UUID id) {
        return numa.detail(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('RECURRING_CREATE')")
    public NumaRecurring.Detail create(@Valid @RequestBody NumaRecurring.Request request, Principal user) {
        return numa.detail(numa.create(request, user.getName()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('RECURRING_EDIT')")
    public NumaRecurring.Detail update(@PathVariable UUID id, @Valid @RequestBody NumaRecurring.Request request) {
        return numa.detail(numa.update(id, request));
    }

    @PostMapping("/{id}/{action:pause|resume|complete}")
    @PreAuthorize("hasAuthority('RECURRING_EDIT')")
    public NumaRecurring.Detail status(@PathVariable UUID id, @PathVariable String action) {
        switch (action) {
            case "pause" -> service.pause(id);
            case "resume" -> service.resume(id);
            default -> service.complete(id);
        }
        return numa.detail(id);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECURRING_DELETE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(id);
    }
}
