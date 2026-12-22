package com.artivisi.accountingfinance.controller;

import com.artivisi.accountingfinance.service.BpjsCalculationService;
import com.artivisi.accountingfinance.service.BpjsCalculationService.BpjsCalculationResult;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.YearMonth;

import static com.artivisi.accountingfinance.controller.ViewConstants.*;

@Controller
@RequestMapping("/bpjs-calculator")
@org.springframework.security.access.prepost.PreAuthorize("hasAuthority('" + com.artivisi.accountingfinance.security.Permission.CALCULATOR_USE + "')")
public class BpjsCalculatorController {

    private final BpjsCalculationService bpjsCalculationService;

    public BpjsCalculatorController(BpjsCalculationService bpjsCalculationService) {
        this.bpjsCalculationService = bpjsCalculationService;
    }

    @GetMapping
    public String showCalculator(Model model) {
        model.addAttribute(ATTR_CURRENT_PAGE, PAGE_BPJS_CALCULATOR);
        model.addAttribute("riskClasses", getRiskClassOptions());
        addJpCeilingInForce(model, YearMonth.now(ZoneId.systemDefault()));
        return "bpjs-calculator/index";
    }

    @PostMapping("/calculate")
    public String calculate(
            @RequestParam BigDecimal salary,
            @RequestParam int riskClass,
            Model model) {
        if (riskClass < 1 || riskClass > 5) {
            throw new IllegalArgumentException("JKK risk class must be 1 to 5: " + riskClass);
        }

        YearMonth period = YearMonth.now(ZoneId.systemDefault());
        BigDecimal jpCeiling = BpjsCalculationService.jpWageCeiling(period);
        addJpCeilingInForce(model, period);
        BpjsCalculationResult result = bpjsCalculationService.calculate(salary, riskClass, period);

        model.addAttribute(ATTR_CURRENT_PAGE, PAGE_BPJS_CALCULATOR);
        model.addAttribute("riskClasses", getRiskClassOptions());
        model.addAttribute("salary", salary);
        model.addAttribute("selectedRiskClass", riskClass);
        model.addAttribute("result", result);

        // Add ceiling info
        model.addAttribute("kesehatanCeiling", BpjsCalculationService.BPJS_KESEHATAN_CEILING);
        model.addAttribute("jpCeiling", jpCeiling);
        model.addAttribute("salaryExceedsKesehatanCeiling",
            salary.compareTo(BpjsCalculationService.BPJS_KESEHATAN_CEILING) > 0);
        model.addAttribute("salaryExceedsJpCeiling",
            salary.compareTo(jpCeiling) > 0);

        return "bpjs-calculator/index";
    }

    private void addJpCeilingInForce(Model model, YearMonth period) {
        model.addAttribute("jpCeilingInForce", BpjsCalculationService.jpWageCeiling(period));
        model.addAttribute("jpCeilingPeriod", BpjsCalculationService.jpWageCeilingEffectiveFrom(period));
    }

    private record RiskClassOption(int value, String label, String rate) {}

    private RiskClassOption[] getRiskClassOptions() {
        return new RiskClassOption[] {
            new RiskClassOption(1, "Class 1 - Very low (IT, services)", "0.24%"),
            new RiskClassOption(2, "Class 2 - Low (retail, trade)", "0.54%"),
            new RiskClassOption(3, "Class 3 - Medium (light manufacturing)", "0.89%"),
            new RiskClassOption(4, "Class 4 - High (construction)", "1.27%"),
            new RiskClassOption(5, "Class 5 - Very high (mining)", "1.74%")
        };
    }
}
