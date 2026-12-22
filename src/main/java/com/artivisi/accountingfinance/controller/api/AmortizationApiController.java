package com.artivisi.accountingfinance.controller.api;

import com.artivisi.accountingfinance.dto.AmortizationScheduleCreateRequest;
import com.artivisi.accountingfinance.dto.AmortizationScheduleResponse;
import com.artivisi.accountingfinance.entity.AmortizationEntry;
import com.artivisi.accountingfinance.entity.AmortizationSchedule;
import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.enums.ScheduleStatus;
import com.artivisi.accountingfinance.enums.ScheduleType;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.service.AmortizationEntryService;
import com.artivisi.accountingfinance.service.AmortizationScheduleService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.ZoneId;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/amortization")
@Tag(name = "Amortization", description = "Amortization schedules (prepaid expense, unearned/accrued revenue, intangible assets) and their entries")
@RequiredArgsConstructor
@Slf4j
public class AmortizationApiController {

    private static final String READ = "hasAuthority('SCOPE_amortization:read')";
    private static final String CREATE = "hasAuthority('SCOPE_amortization:write') and hasAuthority('AMORTIZATION_CREATE')";
    private static final String EDIT = "hasAuthority('SCOPE_amortization:write') and hasAuthority('AMORTIZATION_EDIT')";
    private static final String POST = "hasAuthority('SCOPE_amortization:write') and hasAuthority('AMORTIZATION_POST')";

    private final AmortizationScheduleService scheduleService;
    private final AmortizationEntryService entryService;
    private final ChartOfAccountRepository chartOfAccountRepository;

    @GetMapping("/schedules")
    @PreAuthorize(READ)
    public ResponseEntity<Map<String, Object>> listSchedules(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String scheduleType,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        ScheduleStatus statusEnum = status != null && !status.isBlank() ? ScheduleStatus.valueOf(status.toUpperCase()) : null;
        ScheduleType typeEnum = scheduleType != null && !scheduleType.isBlank() ? ScheduleType.valueOf(scheduleType.toUpperCase()) : null;

        Page<AmortizationSchedule> schedules = scheduleService.findByFilters(statusEnum, typeEnum, search, PageRequest.of(page, size));

        return ResponseEntity.ok(Map.of(
                "items", schedules.getContent().stream().map(AmortizationScheduleResponse::from).toList(),
                "totalElements", schedules.getTotalElements(),
                "totalPages", schedules.getTotalPages(),
                "currentPage", schedules.getNumber(),
                "pageSize", schedules.getSize()));
    }

    @GetMapping("/schedules/{id}")
    @PreAuthorize(READ)
    public ResponseEntity<AmortizationScheduleResponse> getSchedule(@PathVariable UUID id) {
        return ResponseEntity.ok(detail(id));
    }

    @PostMapping("/schedules")
    @PreAuthorize(CREATE)
    public ResponseEntity<AmortizationScheduleResponse> createSchedule(@Valid @RequestBody AmortizationScheduleCreateRequest request) {
        log.info("API: Create amortization schedule - code={}, type={}", request.code(), request.scheduleType());

        AmortizationSchedule schedule = new AmortizationSchedule();
        schedule.setCode(request.code());
        schedule.setName(request.name());
        schedule.setDescription(request.description());
        schedule.setScheduleType(request.scheduleType());
        schedule.setSourceAccount(account(request.sourceAccountCode(), "sumber"));
        schedule.setTargetAccount(account(request.targetAccountCode(), "tujuan"));
        schedule.setTotalAmount(request.totalAmount());
        schedule.setStartDate(request.startDate());
        schedule.setEndDate(request.endDate());
        schedule.setFrequency(request.frequency());
        schedule.setAutoPost(Boolean.TRUE.equals(request.autoPost()));
        schedule.setPostDay(request.postDay() != null ? request.postDay() : 1);

        AmortizationSchedule saved = scheduleService.create(schedule);
        return ResponseEntity.status(HttpStatus.CREATED).body(detail(saved.getId()));
    }

    @PostMapping("/schedules/{id}/cancel")
    @PreAuthorize(EDIT)
    public ResponseEntity<AmortizationScheduleResponse> cancelSchedule(@PathVariable UUID id) {
        log.info("API: Cancel amortization schedule id={}", id);
        scheduleService.cancel(id);
        return ResponseEntity.ok(detail(id));
    }

    @DeleteMapping("/schedules/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Void> deleteSchedule(@PathVariable UUID id) {
        log.info("API: Delete amortization schedule id={}", id);
        scheduleService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/schedules/{id}/entries/{entryId}/post")
    @PreAuthorize(POST)
    public ResponseEntity<AmortizationScheduleResponse.Entry> postEntry(@PathVariable UUID id, @PathVariable UUID entryId) {
        requireEntryOf(id, entryId);
        log.info("API: Post amortization entry schedule={}, entry={}", id, entryId);
        return ResponseEntity.ok(AmortizationScheduleResponse.Entry.from(entryService.postEntry(entryId)));
    }

    @PostMapping("/schedules/{id}/entries/{entryId}/skip")
    @PreAuthorize(POST)
    public ResponseEntity<AmortizationScheduleResponse.Entry> skipEntry(@PathVariable UUID id, @PathVariable UUID entryId) {
        requireEntryOf(id, entryId);
        log.info("API: Skip amortization entry schedule={}, entry={}", id, entryId);
        return ResponseEntity.ok(AmortizationScheduleResponse.Entry.from(entryService.skipEntry(entryId)));
    }

    @PostMapping("/schedules/{id}/entries/post-all")
    @PreAuthorize(POST)
    public ResponseEntity<AmortizationScheduleResponse> postAllEntries(
            @PathVariable UUID id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate until,
            @RequestParam(defaultValue = "false") boolean all) {
        scheduleService.findById(id);
        LocalDate limit = all ? null : until != null ? until : LocalDate.now(ZoneId.systemDefault());
        log.info("API: Post pending amortization entries schedule={} until={}", id, limit);
        entryService.postAllPending(id, limit);
        return ResponseEntity.ok(detail(id));
    }

    private AmortizationScheduleResponse detail(UUID id) {
        AmortizationSchedule schedule = scheduleService.findById(id);
        return AmortizationScheduleResponse.from(schedule, entryService.findByScheduleId(id));
    }

    private void requireEntryOf(UUID scheduleId, UUID entryId) {
        AmortizationEntry entry = entryService.findById(entryId);
        if (!entry.getSchedule().getId().equals(scheduleId)) {
            throw new EntityNotFoundException("Entry " + entryId + " does not belong to schedule " + scheduleId);
        }
    }

    private ChartOfAccount account(String code, String role) {
        return chartOfAccountRepository.findByAccountCode(code)
                .orElseThrow(() -> new EntityNotFoundException("Akun " + role + " tidak ditemukan: " + code));
    }
}
