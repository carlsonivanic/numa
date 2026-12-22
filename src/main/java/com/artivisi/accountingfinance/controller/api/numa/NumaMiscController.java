package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.entity.PayrollDetail;
import com.artivisi.accountingfinance.entity.Employee;
import com.artivisi.accountingfinance.entity.FiscalPeriod;
import com.artivisi.accountingfinance.entity.Transaction;
import com.artivisi.accountingfinance.enums.FiscalPeriodStatus;
import com.artivisi.accountingfinance.enums.TransactionStatus;
import com.artivisi.accountingfinance.repository.EmployeeRepository;
import com.artivisi.accountingfinance.repository.PayrollDetailRepository;
import com.artivisi.accountingfinance.repository.TransactionRepository;
import com.artivisi.accountingfinance.repository.TransactionTagRepository;
import com.artivisi.accountingfinance.repository.UserRepository;
import com.artivisi.accountingfinance.service.AlertService;
import com.artivisi.accountingfinance.service.EmployeeService;
import com.artivisi.accountingfinance.service.FiscalPeriodService;
import com.artivisi.accountingfinance.service.ProductService;
import com.artivisi.accountingfinance.service.TagService;
import com.artivisi.accountingfinance.service.TransactionService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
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

import java.math.BigDecimal;
import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/** Months, alerts, tags, product delete and the employee's own data. */
@RestController
@RequestMapping("/api/numa")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaMiscController {

    public record Month(UUID id, int year, int month, FiscalPeriodStatus status, LocalDateTime monthClosedAt,
                        String monthClosedBy, LocalDateTime taxFiledAt, String taxFiledBy, String notes,
                        long drafts) {}

    public record Note(String notes, String reason) {}

    public record Alert(UUID id, String type, String severity, String message, LocalDateTime triggeredAt) {}

    public record TagOption(UUID id, String code, String name, UUID typeId, String typeName) {}

    public record TagIds(@NotNull List<UUID> tagIds) {}

    public record Payslip(UUID id, String period, BigDecimal grossSalary, BigDecimal totalDeductions,
                          BigDecimal pph21, BigDecimal netPay, String pdfUrl) {}

    public record Profile(String employeeId, String name, String email, String jobTitle, String department,
                          String phone, String address, String bankName, String bankAccountNumber,
                          String bankAccountName) {}

    public record ProfileRequest(@Size(max = 50) String phone, String address, @Size(max = 100) String bankName,
                                 @Size(max = 50) String bankAccountNumber,
                                 @Size(max = 255) String bankAccountName) {}

    private final FiscalPeriodService periods;
    private final AlertService alerts;
    private final TagService tags;
    private final TransactionService transactions;
    private final ProductService products;
    private final TransactionRepository transactionRepository;
    private final TransactionTagRepository transactionTagRepository;
    private final UserRepository userRepository;
    private final EmployeeRepository employeeRepository;
    private final EmployeeService employees;
    private final PayrollDetailRepository payrollDetailRepository;

    // ---------- months ----------

    @GetMapping("/periods")
    @PreAuthorize("hasAuthority('FISCAL_PERIOD_VIEW')")
    public List<Month> periods(@RequestParam int year) {
        return periods.findByYear(year).stream().map(this::month).toList();
    }

    @PostMapping("/periods/generate-year")
    @PreAuthorize("hasAuthority('FISCAL_PERIOD_MANAGE')")
    public List<Month> generate(@RequestParam int year) {
        if (year < 2000 || year > 2100) {
            throw new IllegalArgumentException("Choose a year from 2000 to 2100.");
        }
        for (int month = 1; month <= 12; month++) {
            periods.getOrCreate(year, month);
        }
        return periods(year);
    }

    @PostMapping("/periods/{id}/{action:close|file-tax|reopen}")
    @PreAuthorize("hasAuthority('FISCAL_PERIOD_MANAGE')")
    public Month periodAction(@PathVariable UUID id, @PathVariable String action,
            @RequestBody(required = false) Note note) {
        String notes = note == null ? null : note.notes();
        FiscalPeriod period = switch (action) {
            case "close" -> periods.closeMonth(id, notes);
            case "file-tax" -> periods.fileTax(id, notes);
            default -> periods.reopen(id, note == null ? null : note.reason());
        };
        return month(period);
    }

    private Month month(FiscalPeriod p) {
        return new Month(p.getId(), p.getYear(), p.getMonth(), p.getStatus(), p.getMonthClosedAt(),
                p.getMonthClosedBy(), p.getTaxFiledAt(), p.getTaxFiledBy(), p.getNotes(),
                transactionRepository.countByStatusAndTransactionDateBetween(TransactionStatus.DRAFT,
                        p.getStartDate(), p.getEndDate()));
    }

    // ---------- alerts ----------

    @GetMapping("/alerts")
    @PreAuthorize("hasAuthority('ALERT_VIEW')")
    public List<Alert> alerts() {
        return alerts.findActiveAlerts().stream()
                .map(e -> new Alert(e.getId(), e.getAlertRule().getAlertType().name(), e.getSeverity().name(),
                        e.getMessage(), e.getTriggeredAt()))
                .toList();
    }

    @PostMapping("/alerts/{id}/acknowledge")
    @PreAuthorize("hasAuthority('ALERT_ACKNOWLEDGE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acknowledge(@PathVariable UUID id, Principal user) {
        alerts.acknowledge(id, user.getName());
    }

    // ---------- tags ----------

    @GetMapping("/tags")
    @PreAuthorize("hasAuthority('TAG_VIEW')")
    @Transactional(readOnly = true)
    public List<TagOption> tags() {
        return tags.findAllActive().stream().map(NumaMiscController::tag).toList();
    }

    @GetMapping("/transactions/{id}/tags")
    @PreAuthorize("hasAuthority('TAG_VIEW') and hasAuthority('TRANSACTION_VIEW')")
    @Transactional(readOnly = true)
    public List<TagOption> transactionTags(@PathVariable UUID id) {
        return transactionTagRepository.findByTransactionId(id).stream().map(t -> tag(t.getTag())).toList();
    }

    @PutMapping("/transactions/{id}/tags")
    @PreAuthorize("hasAuthority('TRANSACTION_EDIT')")
    public List<TagOption> setTags(@PathVariable UUID id, @Valid @RequestBody TagIds request) {
        Transaction transaction = transactions.findById(id);
        transactions.assignTags(transaction, request.tagIds().stream().distinct().toList());
        return transactionTagRepository.findByTransactionId(id).stream().map(t -> tag(t.getTag())).toList();
    }

    private static TagOption tag(com.artivisi.accountingfinance.entity.Tag t) {
        return new TagOption(t.getId(), t.getCode(), t.getName(), t.getTagType().getId(), t.getTagType().getName());
    }

    // ---------- products ----------

    @DeleteMapping("/products/{id}")
    @PreAuthorize("hasAuthority('PRODUCT_DELETE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteProduct(@PathVariable UUID id) {
        products.delete(id);
    }

    // ---------- employees ----------

    public record EmployeeState(UUID id, boolean active) {}

    @PostMapping("/employees/{id}/{action:activate|deactivate}")
    @PreAuthorize("hasAuthority('EMPLOYEE_EDIT')")
    public EmployeeState employeeState(@PathVariable UUID id, @PathVariable String action) {
        if ("activate".equals(action)) {
            employees.activate(id);
        } else {
            employees.deactivate(id);
        }
        return new EmployeeState(id, employees.findById(id).isActive());
    }

    // ---------- own data ----------

    @GetMapping("/me/payslips")
    @PreAuthorize("hasAuthority('OWN_PAYSLIP_VIEW')")
    @Transactional(readOnly = true)
    public List<Payslip> payslips(@RequestParam(required = false) Integer year, Principal user) {
        UUID employeeId = me(user).getId();
        List<PayrollDetail> details = year == null
                ? payrollDetailRepository.findPostedByEmployeeId(employeeId).reversed()
                : payrollDetailRepository.findPostedByEmployeeIdAndYear(employeeId, String.valueOf(year));
        return details.stream()
                .map(d -> new Payslip(d.getId(), d.getPayrollRun().getPayrollPeriod(), d.getGrossSalary(),
                        d.getTotalDeductions(), d.getPph21(), d.getNetPay(),
                        "/self-service/payslips/" + d.getId() + "/pdf"))
                .toList();
    }

    @GetMapping("/me/profile")
    @PreAuthorize("hasAuthority('OWN_PROFILE_VIEW')")
    public Profile profile(Principal user) {
        return profile(me(user));
    }

    @PutMapping("/me/profile")
    @PreAuthorize("hasAuthority('OWN_PROFILE_EDIT')")
    public Profile updateProfile(@Valid @RequestBody ProfileRequest request, Principal user) {
        Employee employee = me(user);
        employee.setPhone(request.phone());
        employee.setAddress(request.address());
        employee.setBankName(request.bankName());
        employee.setBankAccountNumber(request.bankAccountNumber());
        employee.setBankAccountName(request.bankAccountName());
        return profile(employeeRepository.save(employee));
    }

    private Employee me(Principal user) {
        return userRepository.findByUsername(user.getName())
                .flatMap(u -> employeeRepository.findByUserId(u.getId()))
                .orElseThrow(() -> new EntityNotFoundException("Your user is not linked to an employee."));
    }

    private static Profile profile(Employee e) {
        return new Profile(e.getEmployeeId(), e.getName(), e.getEmail(), e.getJobTitle(), e.getDepartment(),
                e.getPhone(), e.getAddress(), e.getBankName(), e.getBankAccountNumber(), e.getBankAccountName());
    }
}
