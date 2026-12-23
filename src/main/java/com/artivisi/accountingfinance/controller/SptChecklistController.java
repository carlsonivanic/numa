package com.artivisi.accountingfinance.controller;

import com.artivisi.accountingfinance.util.UiLabels;
import com.artivisi.accountingfinance.entity.FiscalLossCarryforward;
import com.artivisi.accountingfinance.enums.FiscalPeriodStatus;
import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.CoretaxExportService;
import com.artivisi.accountingfinance.service.DepreciationReportService;
import com.artivisi.accountingfinance.service.FiscalPeriodService;
import com.artivisi.accountingfinance.service.PayrollService;
import com.artivisi.accountingfinance.service.ReportService;
import com.artivisi.accountingfinance.service.SptTahunanExportService;
import com.artivisi.accountingfinance.service.TaxReportDetailService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;

import java.math.BigDecimal;
import java.time.Month;
import java.time.ZoneId;
import java.time.LocalDate;
import java.time.Year;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.artivisi.accountingfinance.controller.ViewConstants.ATTR_CURRENT_PAGE;
import static com.artivisi.accountingfinance.controller.ViewConstants.PAGE_SPT_CHECKLIST;

@Controller
@RequestMapping("/reports/spt-checklist")
@RequiredArgsConstructor
@Slf4j
@PreAuthorize("hasAuthority('" + Permission.TAX_REPORT_VIEW + "')")
public class SptChecklistController {

    private static final UiLabels UI = new UiLabels();

    private final ReportService reportService;
    private final TaxReportDetailService taxReportDetailService;
    private final SptTahunanExportService sptTahunanExportService;
    private final FiscalPeriodService fiscalPeriodService;
    private final PayrollService payrollService;
    private final DepreciationReportService depreciationReportService;
    private final com.artivisi.accountingfinance.service.TaxFilingCheckService taxFilingCheckService;

    @GetMapping
    public String show(
            @RequestParam(required = false) Integer year,
            Model model) {

        int targetYear = year != null ? year : Year.now(ZoneId.systemDefault()).getValue() - 1;
        model.addAttribute(ATTR_CURRENT_PAGE, PAGE_SPT_CHECKLIST);
        model.addAttribute("year", targetYear);

        // Generate checklist items
        ChecklistResult checklist = generateChecklist(targetYear);
        model.addAttribute("checklist", checklist);
        model.addAttribute("taxCheckOpen", taxFilingCheckService.checkYear(targetYear).stream()
                .filter(p -> p.openCount() > 0)
                .map(p -> new TaxCheckMonth(p.period().toString(), p.openCount()))
                .toList());

        List<Item> items = items(checklist, targetYear, model.getAttribute("taxCheckOpen") instanceof List<?> open && !open.isEmpty());
        model.addAttribute("items", items);
        model.addAttribute("readyCount", items.stream().filter(i -> i.state().equals("ready")).count());
        model.addAttribute("countedItems", items.stream().filter(i -> !i.state().equals("info")).count());

        return "reports/spt-checklist";
    }

    /** Rows of the page: what to fix first, then what is ready. Each open row has one link that fixes it. */
    private List<Item> items(ChecklistResult c, int year, boolean taxMonthsOpen) {
        String reconciliation = "/reports/rekonsiliasi-fiskal?year=" + year;
        boolean reviewNeeded = c.draftAdjustmentCount() > 0 || !c.adjustmentsToReview().isEmpty();
        boolean corrected = c.hasFiscalAdjustments() && !reviewNeeded;
        List<Item> items = new java.util.ArrayList<>(List.of(
                item(c, "check-financial-statements", "Financial statements", c.hasIncomeStatement() ? "ready" : "open",
                        c.hasIncomeStatement() ? "Revenue " + UI.money(c.totalRevenue()) + ", net profit " + UI.money(c.netIncome())
                                : "No transactions in this year", "/money?new=in", "Add entries"),
                item(c, "check-fiscal-adjustments", "Fiscal corrections", corrected ? "ready" : "open",
                        c.hasFiscalAdjustments() ? c.adjustmentCount() + " corrections" : "No corrections yet",
                        reconciliation, reviewNeeded ? "Review corrections" : "Add corrections"),
                item(c, "check-pph-badan", "PPh Badan due", c.hasPphBadan() ? "ready" : "open",
                        c.hasPphBadan() ? "PPh Badan " + UI.money(c.pphTerutang()) + ", PPh 29 " + UI.money(c.pph29()) : null,
                        reconciliation, "Open reconciliation"),
                item(c, "check-fiscal-periods", "Months closed", c.allMonthsClosed() ? "ready" : "open",
                        c.closedMonths() + " of 12 months closed", "/fiscal-periods?year=" + year, "Close months"),
                item(c, "check-depreciation", "Equipment depreciation", c.hasDepreciation() ? "ready" : "info",
                        c.hasDepreciation() ? c.assetCount() + " equipment items" : "No equipment", "/stock/equipment", "Open equipment"),
                item(c, "check-payroll", "Payroll and PPh 21", c.payrollMonths() > 0 ? "ready" : "info",
                        c.payrollMonths() > 0 ? c.payrollMonths() + " months of payroll" : "No payroll data", "/team/payroll", "Open payroll"),
                item(c, "check-monthly-tax", "Monthly tax check", taxMonthsOpen ? "open" : "ready",
                        taxMonthsOpen ? "Some months have open lines" : "All lines match or are explained", null, null),
                new Item("check-loss-carryforward", "info", "Past losses",
                        c.hasActiveLosses() ? "Loss left to use: " + UI.money(c.activeLossAmount()) : "No past loss to use",
                        null, null)));
        items.sort(java.util.Comparator.comparingInt(i -> List.of("failed", "open", "ready", "info").indexOf(i.state())));
        return items;
    }

    private Item item(ChecklistResult c, String id, String title, String state, String detail, String href, String link) {
        String error = c.errors().get(id);
        if (error != null) {
            return new Item(id, "failed", title, "Check failed: " + error, href, link);
        }
        boolean open = state.equals("open");
        return new Item(id, state, title, detail, open ? href : null, open ? link : null);
    }

    public record Item(String id, String state, String title, String detail, String href, String link) {}

    private ChecklistResult generateChecklist(int year) {
        LocalDate startDate = LocalDate.of(year, Month.JANUARY, 1);
        LocalDate endDate = LocalDate.of(year, Month.DECEMBER, 31);
        Map<String, String> errors = new LinkedHashMap<>();

        // 1. Financial statements available
        boolean hasIncomeStatement;
        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal netIncome = BigDecimal.ZERO;
        try {
            var incomeStatement = reportService.generateIncomeStatementExcludingClosing(startDate, endDate);
            totalRevenue = incomeStatement.totalRevenue();
            netIncome = incomeStatement.netIncome();
            hasIncomeStatement = totalRevenue.compareTo(BigDecimal.ZERO) != 0
                    || incomeStatement.totalExpense().compareTo(BigDecimal.ZERO) != 0;
        } catch (RuntimeException e) {
            hasIncomeStatement = false;
            recordFailure(errors, "check-financial-statements", year, e);
        }

        // 2. Fiscal adjustments entered
        var adjustments = taxReportDetailService.findConfirmedAdjustmentsByYear(year);
        boolean hasFiscalAdjustments = !adjustments.isEmpty();
        int adjustmentCount = adjustments.size();
        int draftAdjustmentCount = taxReportDetailService.findDraftAdjustmentsByYear(year).size();
        List<String> adjustmentsToReview = taxReportDetailService.findAdjustmentsByYear(year).stream()
                .filter(a -> a.isReviewRequired())
                .map(a -> a.getDescription() + ": " + a.getReviewReason())
                .toList();

        // 3. PPh Badan calculated
        boolean hasPphBadan = false;
        BigDecimal pphTerutang = BigDecimal.ZERO;
        BigDecimal pph29 = BigDecimal.ZERO;
        try {
            var rekon = taxReportDetailService.generateRekonsiliasiFiskal(year);
            hasPphBadan = true;
            pphTerutang = rekon.pphBadan().pphTerutang();
            pph29 = rekon.pphBadan().pph29();
        } catch (RuntimeException e) {
            recordFailure(errors, "check-pph-badan", year, e);
        }

        // 4. All monthly fiscal periods closed
        long closedMonths = 0;
        try {
            var periods = fiscalPeriodService.findByYear(year);
            closedMonths = periods.stream()
                    .filter(p -> p.getStatus() == FiscalPeriodStatus.MONTH_CLOSED
                            || p.getStatus() == FiscalPeriodStatus.TAX_FILED)
                    .count();
        } catch (RuntimeException e) {
            recordFailure(errors, "check-fiscal-periods", year, e);
        }
        boolean allMonthsClosed = closedMonths == 12;

        // 5. Fixed assets depreciation run
        boolean hasDepreciation;
        int assetCount = 0;
        try {
            var depReport = depreciationReportService.generateReport(year);
            assetCount = depReport.items().size();
            hasDepreciation = assetCount > 0;
        } catch (RuntimeException e) {
            hasDepreciation = false;
            recordFailure(errors, "check-depreciation", year, e);
        }

        // 6. Payroll complete
        int payrollMonths = 0;
        try {
            var employeeIds = payrollService.getEmployeesWithPayrollInYear(year);
            payrollMonths = employeeIds.isEmpty() ? 0 :
                    payrollService.getYearlyPayrollSummary(employeeIds.getFirst(), year).monthCount();
        } catch (RuntimeException e) {
            recordFailure(errors, "check-payroll", year, e);
        }

        // 7. Loss carryforwards
        var lossReport = sptTahunanExportService.generateLossCarryforward(year);
        boolean hasActiveLosses = lossReport.totalActiveRemaining().compareTo(BigDecimal.ZERO) > 0;

        return new ChecklistResult(
                year, hasIncomeStatement, totalRevenue, netIncome,
                hasFiscalAdjustments, adjustmentCount, draftAdjustmentCount, adjustmentsToReview,
                hasPphBadan, pphTerutang, pph29,
                allMonthsClosed, closedMonths,
                hasDepreciation, assetCount,
                payrollMonths,
                hasActiveLosses, lossReport.totalActiveRemaining(),
                errors
        );
    }

    private void recordFailure(Map<String, String> errors, String item, int year, RuntimeException e) {
        log.error("SPT checklist {} failed for year {}", item, year, e);
        errors.put(item, e.getMessage() != null ? e.getMessage() : e.getClass().getName());
    }

    public record ChecklistResult(
            int year,
            boolean hasIncomeStatement,
            BigDecimal totalRevenue,
            BigDecimal netIncome,
            boolean hasFiscalAdjustments,
            int adjustmentCount,
            int draftAdjustmentCount,
            List<String> adjustmentsToReview,
            boolean hasPphBadan,
            BigDecimal pphTerutang,
            BigDecimal pph29,
            boolean allMonthsClosed,
            long closedMonths,
            boolean hasDepreciation,
            int assetCount,
            int payrollMonths,
            boolean hasActiveLosses,
            BigDecimal activeLossAmount,
            Map<String, String> errors
    ) {}

    /** A masa of the year with open monthly tax check lines. */
    public record TaxCheckMonth(String period, long openCount) {}
}
