package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.entity.Bill;
import com.artivisi.accountingfinance.entity.BillLine;
import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.entity.Client;
import com.artivisi.accountingfinance.entity.DocumentLine;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.InvoiceLine;
import com.artivisi.accountingfinance.entity.Product;
import com.artivisi.accountingfinance.entity.Project;
import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;
import com.artivisi.accountingfinance.entity.Vendor;
import com.artivisi.accountingfinance.enums.AccountType;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.service.BillService;
import com.artivisi.accountingfinance.service.InvoiceService;
import com.artivisi.accountingfinance.service.QuotationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Creates and changes quotes, invoices and bills through the existing services. */
@Service
@RequiredArgsConstructor
@Transactional
public class NumaSales {

    public record LineRequest(
            @NotBlank String description,
            @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal quantity,
            @NotNull @PositiveOrZero @Digits(integer = 17, fraction = 2) BigDecimal unitPrice,
            @DecimalMin("0") @DecimalMax("100") BigDecimal taxRate,
            UUID productId,
            UUID incomeAccountId,
            UUID expenseAccountId) {}

    public record SalesRequest(
            @Size(max = 50) String number,
            @NotNull UUID clientId,
            @NotNull LocalDate date,
            LocalDate dueDate,
            LocalDate validUntil,
            UUID projectId,
            @Size(max = 255) String title,
            String notes,
            String terms,
            @Size(max = 255) String signerName,
            @Size(max = 255) String signerTitle,
            @NotEmpty List<@Valid @NotNull LineRequest> lines) {}

    public record BillRequest(
            @Size(max = 50) String number,
            @NotNull UUID vendorId,
            @Size(max = 100) String vendorInvoiceNumber,
            @NotNull LocalDate date,
            @NotNull LocalDate dueDate,
            String notes,
            @NotEmpty List<@Valid @NotNull LineRequest> lines) {}

    private final InvoiceService invoiceService;
    private final QuotationService quotationService;
    private final BillService billService;
    private final ChartOfAccountRepository accountRepository;

    public UUID createInvoice(SalesRequest request) {
        Invoice invoice = invoice(request);
        invoice.setInvoiceNumber(request.number());
        return invoiceService.create(invoice, invoiceLines(request)).getId();
    }

    public UUID updateInvoice(UUID id, SalesRequest request) {
        Invoice invoice = invoice(request);
        invoice.setInvoiceNumber(blank(request.number())
                ? invoiceService.findById(id).getInvoiceNumber() : request.number());
        return invoiceService.update(id, invoice, invoiceLines(request)).getId();
    }

    private Invoice invoice(SalesRequest request) {
        if (request.dueDate() == null) {
            throw new IllegalArgumentException("Choose a due date.");
        }
        Invoice invoice = new Invoice();
        invoice.setClient(client(request.clientId()));
        invoice.setProject(project(request.projectId()));
        invoice.setInvoiceDate(request.date());
        invoice.setDueDate(request.dueDate());
        invoice.setNotes(request.notes());
        invoice.setSignerName(request.signerName());
        invoice.setSignerTitle(request.signerTitle());
        return invoice;
    }

    private List<InvoiceLine> invoiceLines(SalesRequest request) {
        return request.lines().stream().map(source -> {
            InvoiceLine line = new InvoiceLine();
            fill(line, source);
            line.setIncomeAccount(incomeAccount(source.incomeAccountId()));
            return line;
        }).toList();
    }

    public UUID createQuote(SalesRequest request) {
        Quotation quote = quotationService.newDraftWithDefaults(request.clientId());
        quote.setQuotationNumber(request.number());
        quote.setValidUntil(request.validUntil());
        if (request.terms() != null) {
            quote.setTerms(request.terms());
        }
        apply(quote, request);
        return quotationService.create(quote, quoteLines(request)).getId();
    }

    public UUID updateQuote(UUID id, SalesRequest request) {
        Quotation existing = quotationService.findById(id);
        Quotation quote = new Quotation();
        quote.setQuotationNumber(request.number());
        quote.setClient(client(request.clientId()));
        quote.setValidUntil(request.validUntil() == null ? existing.getValidUntil() : request.validUntil());
        quote.setIntro(existing.getIntro());
        quote.setTerms(request.terms() == null ? existing.getTerms() : request.terms());
        apply(quote, request);
        return quotationService.update(existing.getQuotationNumber(), quote, quoteLines(request)).getId();
    }

    private void apply(Quotation quote, SalesRequest request) {
        quote.setProject(project(request.projectId()));
        quote.setQuotationDate(request.date());
        quote.setSubject(request.title());
        quote.setNotes(request.notes());
        quote.setSignerName(request.signerName());
        quote.setSignerTitle(request.signerTitle());
    }

    private List<QuotationLine> quoteLines(SalesRequest request) {
        return request.lines().stream().map(source -> {
            QuotationLine line = new QuotationLine();
            fill(line, source);
            line.setIncomeAccount(incomeAccount(source.incomeAccountId()));
            return line;
        }).toList();
    }

    public UUID createBill(BillRequest request) {
        Bill bill = bill(request);
        bill.setBillNumber(request.number());
        return billService.create(bill, billLines(request)).getId();
    }

    public UUID updateBill(UUID id, BillRequest request) {
        Bill bill = bill(request);
        bill.setBillNumber(blank(request.number()) ? billService.findById(id).getBillNumber() : request.number());
        return billService.update(id, bill, billLines(request)).getId();
    }

    private static Bill bill(BillRequest request) {
        Vendor vendor = new Vendor();
        vendor.setId(request.vendorId());
        Bill bill = new Bill();
        bill.setVendor(vendor);
        bill.setVendorInvoiceNumber(request.vendorInvoiceNumber());
        bill.setBillDate(request.date());
        bill.setDueDate(request.dueDate());
        bill.setNotes(request.notes());
        return bill;
    }

    private List<BillLine> billLines(BillRequest request) {
        return request.lines().stream().map(source -> {
            BillLine line = new BillLine();
            fill(line, source);
            line.setExpenseAccount(account(source.expenseAccountId()));
            return line;
        }).toList();
    }

    private static void fill(DocumentLine line, LineRequest source) {
        line.setDescription(source.description());
        line.setQuantity(source.quantity());
        line.setUnitPrice(source.unitPrice());
        line.setTaxRate(source.taxRate());
        if (source.productId() != null) {
            Product product = new Product();
            product.setId(source.productId());
            line.setProduct(product);
        }
        line.calculateAmounts();
    }

    private ChartOfAccount account(UUID id) {
        if (id == null) {
            return null;
        }
        ChartOfAccount account = accountRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Category not found."));
        if (Boolean.TRUE.equals(account.getIsHeader()) || !Boolean.TRUE.equals(account.getActive())) {
            throw new IllegalArgumentException("You cannot use the category " + account.getAccountName() + ".");
        }
        return account;
    }

    private ChartOfAccount incomeAccount(UUID id) {
        ChartOfAccount account = account(id);
        if (account != null && account.getAccountType() != AccountType.REVENUE
                && account.getAccountType() != AccountType.LIABILITY) {
            throw new IllegalArgumentException(account.getAccountName() + " is not an income category.");
        }
        return account;
    }

    private static Client client(UUID id) {
        Client client = new Client();
        client.setId(id);
        return client;
    }

    private static Project project(UUID id) {
        if (id == null) {
            return null;
        }
        Project project = new Project();
        project.setId(id);
        return project;
    }

    private static boolean blank(String text) {
        return text == null || text.isBlank();
    }
}
