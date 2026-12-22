package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.enums.ProjectStatus;
import com.artivisi.accountingfinance.service.ProjectService;
import com.artivisi.accountingfinance.service.numa.NumaPage;
import com.artivisi.accountingfinance.service.numa.NumaProjects;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/numa/projects")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('PROJECT_VIEW')")
public class NumaProjectController {

    private final NumaProjects numa;
    private final ProjectService projects;

    @GetMapping
    public NumaPage<NumaProjects.Row> list(@RequestParam(required = false) ProjectStatus status,
            @RequestParam(required = false) UUID clientId,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return numa.list(status, clientId, q, page, size);
    }

    @GetMapping("/{id}")
    public NumaProjects.Detail detail(@PathVariable UUID id) {
        return numa.detail(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PROJECT_CREATE')")
    public NumaProjects.Detail create(@Valid @RequestBody NumaProjects.ProjectRequest request) {
        return numa.detail(numa.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail update(@PathVariable UUID id, @Valid @RequestBody NumaProjects.ProjectRequest request) {
        return numa.detail(numa.update(id, request));
    }

    @PostMapping("/{id}/{action:complete|archive|reactivate}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail status(@PathVariable UUID id, @PathVariable String action) {
        switch (action) {
            case "complete" -> projects.complete(id);
            case "archive" -> projects.archive(id);
            default -> projects.reactivate(id);
        }
        return numa.detail(id);
    }

    @GetMapping("/{id}/profitability")
    @PreAuthorize("hasAuthority('PROJECT_VIEW') and hasAuthority('REPORT_VIEW')")
    public NumaProjects.Profitability profitability(@PathVariable UUID id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return numa.profitability(id, from, to);
    }

    @PostMapping("/{id}/milestones")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail addMilestone(@PathVariable UUID id,
            @Valid @RequestBody NumaProjects.MilestoneRequest request) {
        numa.addMilestone(id, request);
        return numa.detail(id);
    }

    @PutMapping("/{id}/milestones/{milestoneId}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail updateMilestone(@PathVariable UUID id, @PathVariable UUID milestoneId,
            @Valid @RequestBody NumaProjects.MilestoneRequest request) {
        numa.updateMilestone(id, milestoneId, request);
        return numa.detail(id);
    }

    @PostMapping("/{id}/milestones/{milestoneId}/{action:start|complete|reset}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail milestoneAction(@PathVariable UUID id, @PathVariable UUID milestoneId,
            @PathVariable String action) {
        numa.milestoneAction(id, milestoneId, action);
        return numa.detail(id);
    }

    @DeleteMapping("/{id}/milestones/{milestoneId}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail deleteMilestone(@PathVariable UUID id, @PathVariable UUID milestoneId) {
        numa.deleteMilestone(id, milestoneId);
        return numa.detail(id);
    }

    @PostMapping("/{id}/payment-terms")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail addTerm(@PathVariable UUID id, @Valid @RequestBody NumaProjects.TermRequest request) {
        numa.addTerm(id, request);
        return numa.detail(id);
    }

    @PutMapping("/{id}/payment-terms/{termId}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail updateTerm(@PathVariable UUID id, @PathVariable UUID termId,
            @Valid @RequestBody NumaProjects.TermRequest request) {
        numa.updateTerm(id, termId, request);
        return numa.detail(id);
    }

    @DeleteMapping("/{id}/payment-terms/{termId}")
    @PreAuthorize("hasAuthority('PROJECT_EDIT')")
    public NumaProjects.Detail deleteTerm(@PathVariable UUID id, @PathVariable UUID termId) {
        numa.deleteTerm(id, termId);
        return numa.detail(id);
    }

    @PostMapping("/{id}/payment-terms/{termId}/invoice")
    @PreAuthorize("hasAuthority('INVOICE_CREATE')")
    public CreatedInvoice invoice(@PathVariable UUID id, @PathVariable UUID termId) {
        return new CreatedInvoice(numa.generateInvoice(id, termId));
    }

    public record CreatedInvoice(UUID invoiceId) {}
}
