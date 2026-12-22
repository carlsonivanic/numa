package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.entity.JournalTemplate;
import com.artivisi.accountingfinance.entity.RecurringTransaction;
import com.artivisi.accountingfinance.enums.RecurringFrequency;
import com.artivisi.accountingfinance.enums.RecurringStatus;
import com.artivisi.accountingfinance.service.RecurringTransactionService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Scheduled entries, on top of the recurring transaction service. */
@Service
@RequiredArgsConstructor
@Transactional
public class NumaRecurring {

    public record Request(
            @NotBlank @Size(max = 255) String name,
            @NotNull UUID templateId,
            @NotNull @Positive BigDecimal amount,
            @NotBlank @Size(max = 500) String description,
            @NotNull RecurringFrequency frequency,
            @Min(1) @Max(31) Integer dayOfMonth,
            @Min(1) @Max(7) Integer dayOfWeek,
            @NotNull LocalDate startDate,
            LocalDate endDate,
            boolean skipWeekends,
            boolean autoPost,
            @Positive Integer maxOccurrences,
            Map<UUID, UUID> accountMappings) {}

    public record Row(UUID id, String name, String description, BigDecimal amount, UUID templateId,
                      String templateName, RecurringFrequency frequency, Integer dayOfMonth, Integer dayOfWeek,
                      LocalDate startDate, LocalDate endDate, LocalDate nextRunDate, LocalDate lastRunDate,
                      RecurringStatus status, boolean skipWeekends, boolean autoPost, int totalRuns,
                      Integer maxOccurrences) {}

    public record Run(LocalDate scheduledDate, String status, UUID transactionId, String error) {}

    public record Detail(Row recurring, Map<UUID, UUID> accountMappings, List<Run> runs, List<LocalDate> upcoming) {}

    private final RecurringTransactionService service;

    @Transactional(readOnly = true)
    public NumaPage<Row> list(RecurringStatus status, int page, int size) {
        var result = service.findAll(status, PageRequest.of(Math.max(page, 0), NumaSql.size(size), Sort.by("name")));
        return new NumaPage<>(result.map(NumaRecurring::row).toList(), result.getNumber(), result.getSize(),
                result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID id) {
        RecurringTransaction r = service.findByIdWithMappings(id);
        Map<UUID, UUID> mappings = new LinkedHashMap<>();
        r.getAccountMappings().forEach(m -> mappings.put(m.getTemplateLine().getId(), m.getAccount().getId()));
        List<Run> runs = service.findLogsByRecurringId(id).stream()
                .map(l -> new Run(l.getScheduledDate(), l.getStatus().name(),
                        l.getTransaction() == null ? null : l.getTransaction().getId(), l.getErrorMessage()))
                .toList();
        List<LocalDate> upcoming = r.isActive() && r.getNextRunDate() != null
                ? service.previewOccurrences(new RecurringTransactionService.PreviewOccurrenceParams(
                        r.getFrequency(), r.getDayOfMonth(), r.getDayOfWeek(), r.getNextRunDate(), r.isSkipWeekends(),
                        r.getEndDate(), r.getMaxOccurrences() == null ? null : r.getMaxOccurrences() - r.getTotalRuns()), 5)
                : List.of();
        return new Detail(row(r), mappings, runs, upcoming);
    }

    public UUID create(Request request, String username) {
        RecurringTransaction entity = entity(request);
        entity.setCreatedBy(username);
        return service.create(entity, request.accountMappings()).getId();
    }

    public UUID update(UUID id, Request request) {
        service.update(id, entity(request), request.accountMappings());
        return id;
    }

    private static RecurringTransaction entity(Request r) {
        RecurringTransaction entity = new RecurringTransaction();
        entity.setName(r.name());
        JournalTemplate template = new JournalTemplate();
        template.setId(r.templateId());
        entity.setJournalTemplate(template);
        entity.setAmount(r.amount());
        entity.setDescription(r.description());
        entity.setFrequency(r.frequency());
        entity.setDayOfMonth(r.dayOfMonth());
        entity.setDayOfWeek(r.dayOfWeek());
        entity.setStartDate(r.startDate());
        entity.setEndDate(r.endDate());
        entity.setSkipWeekends(r.skipWeekends());
        entity.setAutoPost(r.autoPost());
        entity.setMaxOccurrences(r.maxOccurrences());
        return entity;
    }

    private static Row row(RecurringTransaction r) {
        return new Row(r.getId(), r.getName(), r.getDescription(), r.getAmount(), r.getJournalTemplate().getId(),
                r.getJournalTemplate().getTemplateName(), r.getFrequency(), r.getDayOfMonth(), r.getDayOfWeek(),
                r.getStartDate(), r.getEndDate(), r.getNextRunDate(), r.getLastRunDate(), r.getStatus(),
                r.isSkipWeekends(), r.isAutoPost(), r.getTotalRuns(), r.getMaxOccurrences());
    }
}
