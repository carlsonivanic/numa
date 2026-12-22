package com.artivisi.accountingfinance.controller;

import com.artivisi.accountingfinance.entity.Client;
import com.artivisi.accountingfinance.entity.CompanyConfig;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.Project;
import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;
import com.artivisi.accountingfinance.enums.QuotationStatus;
import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.ClientService;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.artivisi.accountingfinance.service.ProductService;
import com.artivisi.accountingfinance.service.ProjectService;
import com.artivisi.accountingfinance.service.QuotationService;
import com.artivisi.accountingfinance.util.AmountToWordsUtil;
import com.artivisi.accountingfinance.util.DisplayLabels;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.Setter;
import org.springframework.beans.BeanUtils;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static com.artivisi.accountingfinance.controller.ViewConstants.ATTR_CURRENT_PAGE;
import static com.artivisi.accountingfinance.controller.ViewConstants.PAGE_QUOTATIONS;

/** Surat Penawaran web UI. Rules live in {@link QuotationService}; this class only maps and reports them. */
@Controller
@RequestMapping("/quotations")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('" + Permission.INVOICE_VIEW + "')")
public class QuotationController {

    private static final String ATTR_SUCCESS_MESSAGE = "successMessage";
    private static final String ATTR_ERROR_MESSAGE = "errorMessage";
    private static final String ATTR_QUOTATION = "quotation";
    private static final String ATTR_PROJECTS = "projects";
    private static final String ATTR_LINES = "lines";
    private static final String REDIRECT_PREFIX = "redirect:/quotations/";
    private static final String VIEW_FORM = "quotations/form";

    private final QuotationService quotationService;
    private final ClientService clientService;
    private final ProjectService projectService;
    private final ProductService productService;
    private final CompanyConfigService companyConfigService;

    @Getter
    @Setter
    static class EntityRef {
        private UUID id;
    }

    @Getter
    @Setter
    static class QuotationForm {
        private UUID id;

        @Size(max = 50, message = "Nomor penawaran maksimal 50 karakter")
        private String quotationNumber;

        private EntityRef client = new EntityRef();
        // Keeps the combobox label across validation re-renders.
        private String clientLabel;
        private EntityRef project = new EntityRef();

        @NotNull(message = "Tanggal penawaran wajib diisi")
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
        private LocalDate quotationDate;

        @NotNull(message = "Tanggal berlaku sampai wajib diisi")
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
        private LocalDate validUntil;

        @Size(max = 255, message = "Perihal maksimal 255 karakter")
        private String subject;
        private String intro;
        private String terms;
        private String notes;

        @Size(max = 255, message = "Nama penanda tangan maksimal 255 karakter")
        private String signerName;

        @Size(max = 255, message = "Jabatan penanda tangan maksimal 255 karakter")
        private String signerTitle;
    }

    private Quotation toEntity(QuotationForm form) {
        Quotation entity = new Quotation();
        BeanUtils.copyProperties(form, entity, "id", "client", "project");
        if (form.getClient() != null && form.getClient().getId() != null) {
            Client c = new Client();
            c.setId(form.getClient().getId());
            entity.setClient(c);
        }
        if (form.getProject() != null && form.getProject().getId() != null) {
            Project p = new Project();
            p.setId(form.getProject().getId());
            entity.setProject(p);
        }
        return entity;
    }

    // ---------- list ----------

    @GetMapping
    public String list(
            @RequestParam(required = false) QuotationStatus status,
            @RequestParam(required = false) UUID clientId,
            @PageableDefault(size = 20) Pageable pageable,
            Model model) {
        Page<Quotation> quotations = quotationService.findByFilters(status, clientId, pageable);
        model.addAttribute("quotations", quotations);
        model.addAttribute("statuses", QuotationStatus.values());
        model.addAttribute("selectedStatus", status);
        model.addAttribute("selectedClientId", clientId);
        model.addAttribute("selectedClientLabel", clientId == null ? "" : clientLabel(clientId));
        model.addAttribute(ATTR_CURRENT_PAGE, PAGE_QUOTATIONS);
        return "quotations/list";
    }

    // ---------- create / edit ----------

    @GetMapping("/new")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_CREATE + "')")
    public String newForm(@RequestParam(name = "client", required = false) UUID clientId, Model model) {
        model.addAttribute(ATTR_QUOTATION, quotationService.newDraftWithDefaults(clientId));
        populateFormModel(model, List.of());
        return VIEW_FORM;
    }

    @PostMapping("/new")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_CREATE + "')")
    public String create(
            @Valid @ModelAttribute(ATTR_QUOTATION) QuotationForm form,
            BindingResult bindingResult,
            @RequestParam(value = "lineDescription", required = false) List<String> descriptions,
            @RequestParam(value = "lineQuantity", required = false) List<BigDecimal> quantities,
            @RequestParam(value = "lineUnitPrice", required = false) List<BigDecimal> unitPrices,
            @RequestParam(value = "lineTaxRate", required = false) List<BigDecimal> taxRates,
            @RequestParam(value = "lineProductId", required = false) List<String> productIds,
            Model model,
            RedirectAttributes redirectAttributes) {

        List<QuotationLine> lines = buildLines(descriptions, quantities, unitPrices, taxRates, productIds);
        validateClient(form, bindingResult);
        if (bindingResult.hasErrors()) {
            populateFormModel(model, lines);
            return VIEW_FORM;
        }
        try {
            Quotation saved = quotationService.create(toEntity(form), lines);
            redirectAttributes.addFlashAttribute(ATTR_SUCCESS_MESSAGE, "Penawaran berhasil dibuat");
            return REDIRECT_PREFIX + saved.getQuotationNumber();
        } catch (IllegalArgumentException e) {
            rejectFromService(bindingResult, e);
            populateFormModel(model, lines);
            return VIEW_FORM;
        }
    }

    @GetMapping("/{number}/edit")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public String editForm(@PathVariable String number, Model model, RedirectAttributes redirectAttributes) {
        Quotation quotation = quotationService.findByNumber(number);
        if (!quotation.isDraft()) {
            redirectAttributes.addFlashAttribute(ATTR_ERROR_MESSAGE, "Hanya penawaran berstatus Draf yang bisa diubah");
            return REDIRECT_PREFIX + number;
        }
        model.addAttribute(ATTR_QUOTATION, quotation);
        populateFormModel(model, quotation.getLines());
        return VIEW_FORM;
    }

    @PostMapping("/{number}/edit")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public String update(
            @PathVariable String number,
            @Valid @ModelAttribute(ATTR_QUOTATION) QuotationForm form,
            BindingResult bindingResult,
            @RequestParam(value = "lineDescription", required = false) List<String> descriptions,
            @RequestParam(value = "lineQuantity", required = false) List<BigDecimal> quantities,
            @RequestParam(value = "lineUnitPrice", required = false) List<BigDecimal> unitPrices,
            @RequestParam(value = "lineTaxRate", required = false) List<BigDecimal> taxRates,
            @RequestParam(value = "lineProductId", required = false) List<String> productIds,
            Model model,
            RedirectAttributes redirectAttributes) {

        List<QuotationLine> lines = buildLines(descriptions, quantities, unitPrices, taxRates, productIds);
        validateClient(form, bindingResult);
        if (!bindingResult.hasErrors()) {
            try {
                Quotation saved = quotationService.update(number, toEntity(form), lines);
                redirectAttributes.addFlashAttribute(ATTR_SUCCESS_MESSAGE, "Penawaran berhasil diperbarui");
                return REDIRECT_PREFIX + saved.getQuotationNumber();
            } catch (IllegalArgumentException | IllegalStateException e) {
                rejectFromService(bindingResult, e);
            }
        }
        form.setId(quotationService.findByNumber(number).getId());
        populateFormModel(model, lines);
        return VIEW_FORM;
    }

    // ---------- detail + actions ----------

    @GetMapping("/{number}")
    public String detail(@PathVariable String number, Model model) {
        model.addAttribute(ATTR_QUOTATION, quotationService.findByNumber(number));
        model.addAttribute(ATTR_CURRENT_PAGE, PAGE_QUOTATIONS);
        return "quotations/detail";
    }

    @PostMapping("/{number}/send")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_SEND + "')")
    public String send(@PathVariable String number, RedirectAttributes ra) {
        return act(number, ra, "Penawaran ditandai terkirim", () -> quotationService.send(number));
    }

    @PostMapping("/{number}/accept")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public String accept(@PathVariable String number, RedirectAttributes ra) {
        return act(number, ra, "Penawaran ditandai diterima", () -> quotationService.accept(number));
    }

    @PostMapping("/{number}/reject")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public String reject(@PathVariable String number,
                         @RequestParam(required = false) String reason, RedirectAttributes ra) {
        return act(number, ra, "Penawaran ditandai ditolak", () -> quotationService.reject(number, reason));
    }

    @PostMapping("/{number}/convert")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_CREATE + "')")
    public String convert(@PathVariable String number, RedirectAttributes ra) {
        try {
            Invoice invoice = quotationService.convertToInvoice(number);
            ra.addFlashAttribute(ATTR_SUCCESS_MESSAGE, "Invoice " + invoice.getInvoiceNumber() + " dibuat dari penawaran " + number);
            return "redirect:/invoices/" + invoice.getInvoiceNumber();
        } catch (IllegalStateException | IllegalArgumentException e) {
            ra.addFlashAttribute(ATTR_ERROR_MESSAGE, e.getMessage());
            return REDIRECT_PREFIX + number;
        }
    }

    @PostMapping("/{number}/duplicate")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public String duplicate(@PathVariable String number, RedirectAttributes ra) {
        try {
            Quotation copy = quotationService.duplicate(number);
            ra.addFlashAttribute(ATTR_SUCCESS_MESSAGE, "Penawaran disalin dari " + number + " sebagai Draf baru");
            return REDIRECT_PREFIX + copy.getQuotationNumber();
        } catch (IllegalStateException | IllegalArgumentException e) {
            ra.addFlashAttribute(ATTR_ERROR_MESSAGE, e.getMessage());
            return REDIRECT_PREFIX + number;
        }
    }

    @PostMapping("/{number}/delete")
    @PreAuthorize("hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public String delete(@PathVariable String number, RedirectAttributes ra) {
        try {
            quotationService.delete(number);
            ra.addFlashAttribute(ATTR_SUCCESS_MESSAGE, "Penawaran berhasil dihapus");
            return "redirect:/quotations";
        } catch (IllegalStateException e) {
            ra.addFlashAttribute(ATTR_ERROR_MESSAGE, e.getMessage());
            return REDIRECT_PREFIX + number;
        }
    }

    // ---------- print ----------

    /** For numbers with "/", which cannot travel in a path segment. */
    @GetMapping("/print")
    public String printByNumber(@RequestParam("number") String number, Model model) {
        return print(number, model);
    }

    @GetMapping("/{number}/print")
    public String print(@PathVariable String number, Model model) {
        Quotation quotation = quotationService.findByNumber(number);
        CompanyConfig company = companyConfigService.getConfig();
        model.addAttribute(ATTR_QUOTATION, quotation);
        model.addAttribute("company", company);
        model.addAttribute("signerName", !org.springframework.util.StringUtils.hasText(quotation.getSignerName()) ? company.getSigningOfficerName() : quotation.getSignerName());
        model.addAttribute("signerTitle", !org.springframework.util.StringUtils.hasText(quotation.getSignerTitle()) ? company.getSigningOfficerTitle() : quotation.getSignerTitle());
        model.addAttribute("amountInWords", AmountToWordsUtil.toWords(quotation.getTotalAmount()));
        // Formal letter: Indonesian month names regardless of the browser locale
        model.addAttribute("idLocale", java.util.Locale.forLanguageTag("id-ID"));
        return "quotations/print";
    }

    // ---------- helpers ----------

    private String clientLabel(UUID clientId) {
        Client c = clientService.findById(clientId);
        return DisplayLabels.codeName(c.getCode(), c.getName());
    }

    private String act(String number, RedirectAttributes ra, String okMessage, Runnable action) {
        try {
            action.run();
            ra.addFlashAttribute(ATTR_SUCCESS_MESSAGE, okMessage);
        } catch (IllegalStateException | IllegalArgumentException e) {
            ra.addFlashAttribute(ATTR_ERROR_MESSAGE, e.getMessage());
        }
        return REDIRECT_PREFIX + number;
    }

    private static void validateClient(QuotationForm form, BindingResult bindingResult) {
        if (form.getClient() == null || form.getClient().getId() == null) {
            bindingResult.rejectValue("client", "required", "Klien wajib diisi");
        }
    }

    private static void rejectFromService(BindingResult bindingResult, RuntimeException e) {
        if (e.getMessage() != null && e.getMessage().startsWith("Nomor penawaran")) {
            bindingResult.rejectValue("quotationNumber", "duplicate", e.getMessage());
        } else {
            bindingResult.reject("error", e.getMessage());
        }
    }

    private void populateFormModel(Model model, List<QuotationLine> lines) {
        model.addAttribute("company", companyConfigService.getConfig());
        model.addAttribute(ATTR_PROJECTS, projectService.findActiveProjects());
        model.addAttribute(ATTR_CURRENT_PAGE, PAGE_QUOTATIONS);
        model.addAttribute(ATTR_LINES, lines);
        model.addAttribute("validityDays", companyConfigService.getConfig().getQuotationValidityDays());
    }

    private List<QuotationLine> buildLines(List<String> descriptions, List<BigDecimal> quantities,
                                           List<BigDecimal> unitPrices, List<BigDecimal> taxRates,
                                           List<String> productIds) {
        List<QuotationLine> lines = new ArrayList<>();
        if (descriptions == null) {
            return lines;
        }
        for (int i = 0; i < descriptions.size(); i++) {
            String desc = descriptions.get(i);
            if (desc == null || desc.isBlank()) {
                continue;
            }
            QuotationLine line = new QuotationLine();
            line.setDescription(desc);
            BigDecimal qty = listValue(quantities, i);
            BigDecimal price = listValue(unitPrices, i);
            line.setQuantity(qty != null ? qty : BigDecimal.ONE);
            line.setUnitPrice(price != null ? price : BigDecimal.ZERO);
            line.setTaxRate(listValue(taxRates, i));
            String productId = listValue(productIds, i);
            if (productId != null && !productId.isBlank()) {
                line.setProduct(productService.findById(UUID.fromString(productId)).orElse(null));
            }
            line.calculateAmounts();
            lines.add(line);
        }
        return lines;
    }

    private static <T> T listValue(List<T> list, int index) {
        return list != null && index < list.size() ? list.get(index) : null;
    }
}
