package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.Project;
import com.artivisi.accountingfinance.entity.ProjectMilestone;
import com.artivisi.accountingfinance.entity.ProjectPaymentTerm;
import com.artivisi.accountingfinance.enums.MilestoneStatus;
import com.artivisi.accountingfinance.enums.PaymentTrigger;
import com.artivisi.accountingfinance.enums.ProjectStatus;
import com.artivisi.accountingfinance.service.InvoiceService;
import com.artivisi.accountingfinance.service.ProjectMilestoneService;
import com.artivisi.accountingfinance.service.ProjectPaymentTermService;
import com.artivisi.accountingfinance.service.ProjectProfitabilityService;
import com.artivisi.accountingfinance.service.ProjectService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.UUID;

/** Projects with their milestones and payment terms, on top of the project services. */
@Service
@RequiredArgsConstructor
@Transactional
public class NumaProjects {

    public record ProjectRequest(
            @NotBlank @Size(max = 50) String code,
            @NotBlank @Size(max = 255) String name,
            UUID clientId,
            String description,
            @PositiveOrZero BigDecimal contractValue,
            @PositiveOrZero BigDecimal budgetAmount,
            LocalDate startDate,
            LocalDate endDate) {}

    public record MilestoneRequest(
            @Min(1) Integer sequence,
            @NotBlank @Size(max = 255) String name,
            String description,
            @Min(0) @Max(100) Integer weightPercent,
            LocalDate targetDate) {}

    public record TermRequest(
            @Min(1) Integer sequence,
            @NotBlank @Size(max = 255) String name,
            @PositiveOrZero BigDecimal percentage,
            @PositiveOrZero BigDecimal amount,
            @NotNull PaymentTrigger dueTrigger,
            UUID milestoneId,
            LocalDate dueDate) {}

    public record Row(UUID id, String code, String name, UUID clientId, String clientName, ProjectStatus status,
                      BigDecimal contractValue, BigDecimal budgetAmount, LocalDate startDate, LocalDate endDate,
                      int progress, BigDecimal billed, BigDecimal paid) {}

    public record Milestone(UUID id, int sequence, String name, String description, int weightPercent,
                            LocalDate targetDate, LocalDate actualDate, MilestoneStatus status) {}

    public record InvoiceRef(UUID id, String number, String status, BigDecimal total, LocalDate date) {}

    public record Term(UUID id, int sequence, String name, BigDecimal percentage, BigDecimal amount,
                       BigDecimal calculatedAmount, PaymentTrigger dueTrigger, UUID milestoneId, LocalDate dueDate,
                       List<InvoiceRef> invoices) {}

    public record Detail(Row project, String description, List<Milestone> milestones, List<Term> paymentTerms,
                         List<InvoiceRef> invoices) {}

    public record Line(UUID accountId, String code, String name, BigDecimal amount) {}

    public record Profitability(LocalDate from, LocalDate to, List<Line> income, List<Line> expense,
                                BigDecimal totalIncome, BigDecimal totalExpense, BigDecimal profit,
                                BigDecimal marginPercent) {}

    private final ProjectService projects;
    private final ProjectMilestoneService milestones;
    private final ProjectPaymentTermService terms;
    private final ProjectProfitabilityService profitability;
    private final InvoiceService invoices;
    private final JdbcClient jdbc;

    private record Figures(UUID id, int progress, BigDecimal billed, BigDecimal paid) {}

    @Transactional(readOnly = true)
    public NumaPage<Row> list(ProjectStatus status, UUID clientId, String q, int page, int size) {
        var result = projects.findByFilters(status, clientId, q,
                PageRequest.of(Math.max(page, 0), NumaSql.size(size), Sort.by("code")));
        var figures = figures(result.map(Project::getId).toList());
        return new NumaPage<>(result.map(p -> row(p, figures.get(p.getId()))).toList(), result.getNumber(), result.getSize(),
                result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID id) {
        Project project = projects.findById(id);
        List<Invoice> all = invoices.findByProjectId(id);
        return new Detail(row(project, figures(List.of(id)).get(id)), project.getDescription(),
                milestones.findByProjectId(id).stream()
                        .sorted(Comparator.comparing(ProjectMilestone::getSequence))
                        .map(m -> new Milestone(m.getId(), m.getSequence(), m.getName(), m.getDescription(),
                                m.getWeightPercent() == null ? 0 : m.getWeightPercent(), m.getTargetDate(),
                                m.getActualDate(), m.getStatus()))
                        .toList(),
                terms.findByProjectId(id).stream()
                        .sorted(Comparator.comparing(ProjectPaymentTerm::getSequence))
                        .map(t -> new Term(t.getId(), t.getSequence(), t.getName(), t.getPercentage(), t.getAmount(),
                                t.getCalculatedAmount(project.getContractValue()), t.getDueTrigger(),
                                t.getMilestone() == null ? null : t.getMilestone().getId(), t.getDueDate(),
                                all.stream()
                                        .filter(i -> i.getPaymentTerm() != null && i.getPaymentTerm().getId().equals(t.getId()))
                                        .map(NumaProjects::ref).toList()))
                        .toList(),
                all.stream().map(NumaProjects::ref).toList());
    }

    public UUID create(ProjectRequest request) {
        return projects.create(entity(request), request.clientId()).getId();
    }

    public UUID update(UUID id, ProjectRequest request) {
        Project project = entity(request);
        project.setStatus(projects.findById(id).getStatus());
        projects.update(id, project, request.clientId());
        return id;
    }

    public void addMilestone(UUID projectId, MilestoneRequest request) {
        milestones.create(projectId, milestone(request, request.sequence()));
    }

    public void updateMilestone(UUID projectId, UUID id, MilestoneRequest request) {
        ProjectMilestone existing = milestoneOf(projectId, id);
        milestones.update(id, milestone(request,
                request.sequence() == null ? existing.getSequence() : request.sequence()));
    }

    public void milestoneAction(UUID projectId, UUID id, String action) {
        milestoneOf(projectId, id);
        switch (action) {
            case "start" -> milestones.startMilestone(id);
            case "complete" -> milestones.completeMilestone(id);
            case "reset" -> milestones.resetMilestone(id);
            default -> throw new IllegalArgumentException("Unknown action: " + action);
        }
    }

    public void deleteMilestone(UUID projectId, UUID id) {
        milestoneOf(projectId, id);
        milestones.delete(id);
    }

    public void addTerm(UUID projectId, TermRequest request) {
        ProjectPaymentTerm term = term(request);
        term.setSequence(request.sequence());
        terms.create(projectId, term);
    }

    public void updateTerm(UUID projectId, UUID id, TermRequest request) {
        termOf(projectId, id);
        ProjectPaymentTerm term = term(request);
        term.setSequence(request.sequence());
        terms.update(id, term);
    }

    public void deleteTerm(UUID projectId, UUID id) {
        termOf(projectId, id);
        terms.delete(id);
    }

    /** Returns the id of the new draft invoice. */
    public UUID generateInvoice(UUID projectId, UUID termId) {
        termOf(projectId, termId);
        return invoices.createFromPaymentTerm(termId).getId();
    }

    @Transactional(readOnly = true)
    public Profitability profitability(UUID id, LocalDate from, LocalDate to) {
        var report = profitability.calculateProjectProfitability(id, from, to);
        return new Profitability(from, to, lines(report.revenueItems()), lines(report.expenseItems()),
                report.totalRevenue(), report.totalExpense(), report.grossProfit(), report.profitMargin());
    }

    private static List<Line> lines(List<ProjectProfitabilityService.ProfitabilityLineItem> items) {
        return items.stream().map(i -> new Line(i.account().getId(), i.account().getAccountCode(),
                i.account().getAccountName(), i.amount())).toList();
    }

    /** Progress from the completed milestones; billed and paid from the invoices that are sent. */
    private Map<UUID, Figures> figures(List<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return jdbc.sql("""
                        SELECT p.id,
                               (SELECT COALESCE(SUM(m.weight_percent), 0) FROM project_milestones m
                                WHERE m.id_project = p.id AND m.status = 'COMPLETED') AS progress,
                               (SELECT COALESCE(SUM(i.amount + i.tax_amount), 0) FROM invoices i
                                WHERE i.id_project = p.id AND i.status NOT IN ('DRAFT', 'CANCELLED')) AS billed,
                               (SELECT COALESCE(SUM(x.amount), 0) FROM invoice_payments x
                                JOIN invoices i ON i.id = x.id_invoice
                                WHERE i.id_project = p.id AND i.status NOT IN ('DRAFT', 'CANCELLED')) AS paid
                        FROM projects p WHERE p.id IN (:ids)""")
                .param("ids", ids).query(Figures.class).list().stream()
                .collect(Collectors.toMap(Figures::id, f -> f));
    }

    private static Row row(Project p, Figures f) {
        return new Row(p.getId(), p.getCode(), p.getName(), p.getClient() == null ? null : p.getClient().getId(),
                p.getClient() == null ? null : p.getClient().getName(), p.getStatus(), p.getContractValue(),
                p.getBudgetAmount(), p.getStartDate(), p.getEndDate(), f.progress(), f.billed(), f.paid());
    }

    private static InvoiceRef ref(Invoice i) {
        return new InvoiceRef(i.getId(), i.getInvoiceNumber(), i.getStatus().name(),
                i.getAmount().add(i.getTaxAmount() == null ? BigDecimal.ZERO : i.getTaxAmount()), i.getInvoiceDate());
    }

    private ProjectMilestone milestoneOf(UUID projectId, UUID id) {
        ProjectMilestone milestone = milestones.findById(id);
        if (!milestone.getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("The milestone is not part of this project.");
        }
        return milestone;
    }

    private void termOf(UUID projectId, UUID id) {
        if (!terms.findById(id).getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("The payment term is not part of this project.");
        }
    }

    private static Project entity(ProjectRequest r) {
        Project project = new Project();
        project.setCode(r.code());
        project.setName(r.name());
        project.setDescription(r.description());
        project.setContractValue(r.contractValue());
        project.setBudgetAmount(r.budgetAmount());
        project.setStartDate(r.startDate());
        project.setEndDate(r.endDate());
        return project;
    }

    private static ProjectMilestone milestone(MilestoneRequest r, Integer sequence) {
        ProjectMilestone milestone = new ProjectMilestone();
        milestone.setSequence(sequence);
        milestone.setName(r.name());
        milestone.setDescription(r.description());
        milestone.setWeightPercent(r.weightPercent() == null ? 0 : r.weightPercent());
        milestone.setTargetDate(r.targetDate());
        return milestone;
    }

    private static ProjectPaymentTerm term(TermRequest r) {
        ProjectPaymentTerm term = new ProjectPaymentTerm();
        term.setName(r.name());
        term.setPercentage(r.percentage());
        term.setAmount(r.amount());
        term.setDueTrigger(r.dueTrigger());
        term.setDueDate(r.dueDate());
        if (r.milestoneId() != null) {
            ProjectMilestone milestone = new ProjectMilestone();
            milestone.setId(r.milestoneId());
            term.setMilestone(milestone);
        }
        return term;
    }
}
