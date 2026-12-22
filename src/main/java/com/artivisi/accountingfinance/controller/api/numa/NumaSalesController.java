package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.dto.DocumentResponse;
import com.artivisi.accountingfinance.dto.QuotationRejectRequest;
import com.artivisi.accountingfinance.service.DocumentService;
import com.artivisi.accountingfinance.service.InvoiceService;
import com.artivisi.accountingfinance.service.QuotationService;
import com.artivisi.accountingfinance.service.numa.NumaBooks;
import com.artivisi.accountingfinance.service.numa.NumaDocuments;
import com.artivisi.accountingfinance.service.numa.NumaSales;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import java.security.Principal;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/numa/sales")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaSalesController {

    private final NumaDocuments documents;
    private final NumaSales sales;
    private final NumaBooks books;
    private final InvoiceService invoiceService;
    private final QuotationService quotationService;
    private final DocumentService documentService;

    @GetMapping
    @PreAuthorize("hasAuthority('INVOICE_VIEW')")
    public NumaDocuments.Listing<NumaDocuments.SalesRow> list(@RequestParam(required = false) String group,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID clientId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate paidFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate paidTo,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return documents.sales(new NumaDocuments.Filter(group, q, clientId, from, to), paidFrom, paidTo, page, size);
    }

    public record NextNumber(String number) {}

    /** The number that an empty number field gives now. */
    @GetMapping("/next-number")
    @PreAuthorize("hasAuthority('INVOICE_CREATE')")
    public NextNumber nextNumber(@RequestParam(defaultValue = "INVOICE") String kind) {
        return new NextNumber(kind.toUpperCase(Locale.ROOT).startsWith("QUOTE")
                ? quotationService.nextNumber() : invoiceService.nextNumber());
    }

    @GetMapping("/{kind}/{id}")
    @PreAuthorize("hasAuthority('INVOICE_VIEW')")
    public NumaDocuments.SalesDetail detail(@PathVariable String kind, @PathVariable UUID id) {
        // "quote", "quotes", "QUOTE" and the same for invoices.
        String name = kind.toUpperCase(Locale.ROOT);
        return documents.salesDetail(name.endsWith("S") ? name.substring(0, name.length() - 1) : name, id);
    }

    private NumaDocuments.SalesDetail quote(UUID id) {
        return documents.salesDetail("QUOTE", id);
    }

    private NumaDocuments.SalesDetail invoice(UUID id) {
        return documents.salesDetail("INVOICE", id);
    }

    private String number(UUID quoteId) {
        return quotationService.findById(quoteId).getQuotationNumber();
    }

    @PostMapping("/quotes")
    @PreAuthorize("hasAuthority('INVOICE_CREATE')")
    public NumaDocuments.SalesDetail createQuote(@Valid @RequestBody NumaSales.SalesRequest request) {
        return quote(sales.createQuote(request));
    }

    @PutMapping("/quotes/{id}")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    public NumaDocuments.SalesDetail updateQuote(@PathVariable UUID id, @Valid @RequestBody NumaSales.SalesRequest request) {
        return quote(sales.updateQuote(id, request));
    }

    @PostMapping("/quotes/{id}/send")
    @PreAuthorize("hasAuthority('INVOICE_SEND')")
    public NumaDocuments.SalesDetail sendQuote(@PathVariable UUID id) {
        quotationService.send(number(id));
        return quote(id);
    }

    @PostMapping("/quotes/{id}/accept")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    public NumaDocuments.SalesDetail acceptQuote(@PathVariable UUID id) {
        quotationService.accept(number(id));
        return quote(id);
    }

    @PostMapping("/quotes/{id}/reject")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    public NumaDocuments.SalesDetail rejectQuote(@PathVariable UUID id,
            @RequestBody(required = false) QuotationRejectRequest request) {
        quotationService.reject(number(id), request == null ? null : request.reason());
        return quote(id);
    }

    /** Returns the new draft invoice. */
    @PostMapping("/quotes/{id}/convert")
    @PreAuthorize("hasAuthority('INVOICE_CREATE')")
    public NumaDocuments.SalesDetail convert(@PathVariable UUID id) {
        return invoice(quotationService.convertToInvoice(number(id)).getId());
    }

    /** Returns the new draft quote. */
    @PostMapping("/quotes/{id}/duplicate")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    public NumaDocuments.SalesDetail duplicate(@PathVariable UUID id) {
        return quote(quotationService.duplicate(number(id)).getId());
    }

    @DeleteMapping("/quotes/{id}")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteQuote(@PathVariable UUID id) {
        quotationService.delete(number(id));
    }

    @PostMapping("/invoices")
    @PreAuthorize("hasAuthority('INVOICE_CREATE')")
    public NumaDocuments.SalesDetail createInvoice(@Valid @RequestBody NumaSales.SalesRequest request) {
        return invoice(sales.createInvoice(request));
    }

    @PutMapping("/invoices/{id}")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    public NumaDocuments.SalesDetail updateInvoice(@PathVariable UUID id, @Valid @RequestBody NumaSales.SalesRequest request) {
        return invoice(sales.updateInvoice(id, request));
    }

    @PostMapping("/invoices/{id}/send")
    @PreAuthorize("hasAuthority('INVOICE_SEND')")
    public NumaDocuments.SalesDetail sendInvoice(@PathVariable UUID id) {
        books.sendInvoice(id);
        return invoice(id);
    }

    @PostMapping("/invoices/{id}/cancel")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    public NumaDocuments.SalesDetail cancelInvoice(@PathVariable UUID id) {
        books.cancelInvoice(id);
        return invoice(id);
    }

    @DeleteMapping("/invoices/{id}")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteInvoice(@PathVariable UUID id) {
        invoiceService.delete(id);
    }

    @PostMapping("/invoices/{id}/documents")
    @PreAuthorize("hasAuthority('INVOICE_EDIT')")
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentResponse attach(@PathVariable UUID id, @RequestParam("file") MultipartFile file, Principal user)
            throws IOException {
        return DocumentResponse.from(documentService.uploadForInvoice(id, file, user.getName()));
    }

    @PostMapping("/invoices/{id}/payments")
    @PreAuthorize("hasAuthority('INVOICE_MARK_PAID')")
    public NumaDocuments.SalesDetail pay(@PathVariable UUID id, @Valid @RequestBody NumaBooks.PaymentRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        books.recordInvoicePayment(id, request, idempotencyKey);
        return invoice(id);
    }

    @DeleteMapping("/invoices/{id}/payments/{paymentId}")
    @PreAuthorize("hasAuthority('INVOICE_MARK_PAID')")
    public NumaDocuments.SalesDetail deletePayment(@PathVariable UUID id, @PathVariable UUID paymentId) {
        books.deleteInvoicePayment(id, paymentId);
        return invoice(id);
    }
}
