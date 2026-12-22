package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.dto.DocumentResponse;
import com.artivisi.accountingfinance.service.BillService;
import com.artivisi.accountingfinance.service.DocumentService;
import com.artivisi.accountingfinance.service.numa.NumaBooks;
import com.artivisi.accountingfinance.service.numa.NumaDocuments;
import com.artivisi.accountingfinance.service.numa.NumaSales;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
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
@RequestMapping("/api/numa/bills")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaBillController {

    private final NumaDocuments documents;
    private final NumaSales sales;
    private final NumaBooks books;
    private final BillService billService;
    private final DocumentService documentService;

    @GetMapping
    @PreAuthorize("hasAuthority('BILL_VIEW')")
    public NumaDocuments.Listing<NumaDocuments.BillRow> list(@RequestParam(required = false) String group,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID vendorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return documents.bills(new NumaDocuments.Filter(group, q, vendorId, from, to), page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('BILL_VIEW')")
    public NumaDocuments.BillDetail detail(@PathVariable UUID id) {
        return documents.billDetail(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('BILL_CREATE')")
    public NumaDocuments.BillDetail create(@Valid @RequestBody NumaSales.BillRequest request) {
        return documents.billDetail(sales.createBill(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('BILL_EDIT')")
    public NumaDocuments.BillDetail update(@PathVariable UUID id, @Valid @RequestBody NumaSales.BillRequest request) {
        return documents.billDetail(sales.updateBill(id, request));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAuthority('BILL_APPROVE')")
    public NumaDocuments.BillDetail approve(@PathVariable UUID id) {
        books.approveBill(id);
        return documents.billDetail(id);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('BILL_EDIT')")
    public NumaDocuments.BillDetail cancel(@PathVariable UUID id) {
        books.cancelBill(id);
        return documents.billDetail(id);
    }

    @PostMapping("/{id}/documents")
    @PreAuthorize("hasAuthority('BILL_EDIT')")
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentResponse attach(@PathVariable UUID id, @RequestParam("file") MultipartFile file, Principal user)
            throws IOException {
        return DocumentResponse.from(documentService.uploadForBill(id, file, user.getName()));
    }

    @GetMapping("/{id}/documents")
    @PreAuthorize("hasAuthority('BILL_VIEW')")
    public List<DocumentResponse> attachments(@PathVariable UUID id) {
        return documentService.findByBillId(id).stream().map(DocumentResponse::from).toList();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('BILL_EDIT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        billService.delete(id);
    }

    @PostMapping("/{id}/payments")
    @PreAuthorize("hasAuthority('BILL_MARK_PAID')")
    public NumaDocuments.BillDetail pay(@PathVariable UUID id, @Valid @RequestBody NumaBooks.PaymentRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        books.recordBillPayment(id, request, idempotencyKey);
        return documents.billDetail(id);
    }

    @DeleteMapping("/{id}/payments/{paymentId}")
    @PreAuthorize("hasAuthority('BILL_MARK_PAID')")
    public NumaDocuments.BillDetail deletePayment(@PathVariable UUID id, @PathVariable UUID paymentId) {
        books.deleteBillPayment(id, paymentId);
        return documents.billDetail(id);
    }
}
