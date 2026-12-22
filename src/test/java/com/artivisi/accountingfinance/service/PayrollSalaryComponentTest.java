package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import com.artivisi.accountingfinance.entity.Employee;
import com.artivisi.accountingfinance.entity.PayrollDetail;
import com.artivisi.accountingfinance.entity.PayrollRun;
import com.artivisi.accountingfinance.repository.EmployeeRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Pay from salary components, figures calculated by hand. EMP001 is TK/0, TER category A. Year 2156. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
@DisplayName("Payroll from salary components")
class PayrollSalaryComponentTest {

    private static final BigDecimal DEFAULT_BASE = new BigDecimal("5000000");

    @Autowired private PayrollService payrollService;
    @Autowired private EmployeeRepository employeeRepository;
    @Autowired private EntityManager entityManager;
    @Autowired private JdbcTemplate jdbc;

    @Test
    @DisplayName("base, allowances, non-taxable income, deductions, BPJS and PPh 21")
    void runUsesComponents() {
        Employee employee = emp001();
        UUID reimbursement = UUID.randomUUID();
        jdbc.update("INSERT INTO salary_components (id, code, name, component_type, is_percentage, is_system, "
                + "display_order, is_taxable, active) VALUES (?, 'NONTAX', 'Non taxable', 'EARNING', FALSE, FALSE, 80, "
                + "FALSE, TRUE)", reimbursement);
        assign(employee, "GAPOK", "9000000");
        assign(employee, "TJ-TRANS", null); // component default 500,000
        assign(employee, "TJ-POSISI", "1000000");
        assign(employee, "LEMBUR", "600000");
        assign(employee, "NONTAX", "300000");
        assign(employee, "POT-LAIN", "250000");
        assign(employee, "BPJS-KES-K", null); // ignored: the run calculates BPJS

        PayrollRun run = payrollService.createPayrollRun(YearMonth.of(2156, 3));
        payrollService.calculatePayroll(run.getId(), DEFAULT_BASE, 1);
        PayrollDetail d = detailOf(run, employee);

        assertThat(d.getBaseSalary()).isEqualByComparingTo("9000000");
        assertThat(d.getFixedAllowances()).isEqualByComparingTo("1800000");
        assertThat(d.getVariableAllowances()).isEqualByComparingTo("600000");
        assertThat(d.getGrossSalary()).isEqualByComparingTo("11400000");
        assertThat(d.getTaxableGross()).isEqualByComparingTo("11100000");
        // BPJS on base + fixed = 10,800,000
        assertThat(d.getBpjsKesEmployee()).isEqualByComparingTo("108000");
        assertThat(d.getBpjsJhtEmployee()).isEqualByComparingTo("216000");
        assertThat(d.getBpjsJpEmployee()).isEqualByComparingTo("108000");
        assertThat(d.getBpjsKesCompany()).isEqualByComparingTo("432000");
        // TER A, 11,100,000: 3.5%
        assertThat(d.getPph21()).isEqualByComparingTo("388500");
        assertThat(d.getOtherDeductions()).isEqualByComparingTo("250000");
        assertThat(d.getTotalDeductions()).isEqualByComparingTo("1070500");
        assertThat(d.getNetPay()).isEqualByComparingTo("10329500");
    }

    @Test
    @DisplayName("without components the run's salary applies; a cancelled run does not block the month")
    void fallbackAndCancelledRun() {
        Employee employee = emp001();
        PayrollRun first = payrollService.createPayrollRun(YearMonth.of(2156, 4));
        payrollService.calculatePayroll(first.getId(), DEFAULT_BASE, 1);
        assertThat(detailOf(first, employee).getGrossSalary()).isEqualByComparingTo(DEFAULT_BASE);

        payrollService.cancelPayroll(first.getId(), "test");
        entityManager.flush();
        PayrollRun second = payrollService.createPayrollRun(YearMonth.of(2156, 4));
        entityManager.flush();

        assertThat(payrollService.findByPeriod("2156-04")).get().extracting(PayrollRun::getId).isEqualTo(second.getId());
    }

    private void assign(Employee employee, String code, String amount) {
        jdbc.update("INSERT INTO employee_salary_components (id, employee_id, salary_component_id, amount, effective_date) "
                        + "SELECT ?, ?, id, ?, DATE '2024-01-01' FROM salary_components WHERE code = ?",
                UUID.randomUUID(), employee.getId(), amount == null ? null : new BigDecimal(amount), code);
    }

    private PayrollDetail detailOf(PayrollRun run, Employee employee) {
        return payrollService.getPayrollDetails(run.getId()).stream()
                .filter(d -> d.getEmployee().getId().equals(employee.getId()))
                .findFirst().orElseThrow();
    }

    private Employee emp001() {
        return employeeRepository.findByEmployeeId("EMP001").orElseThrow();
    }
}
