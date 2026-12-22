package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.service.numa.NumaDocuments;
import com.artivisi.accountingfinance.service.numa.NumaPage;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/numa")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaOpenItemController {

    private final NumaDocuments documents;

    @GetMapping("/receivables")
    @PreAuthorize("hasAuthority('CLIENT_VIEW') and hasAuthority('INVOICE_VIEW')")
    public NumaDocuments.OpenItems receivables(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return documents.openItems(true, asOf);
    }

    @GetMapping("/payables")
    @PreAuthorize("hasAuthority('VENDOR_VIEW') and hasAuthority('BILL_VIEW')")
    public NumaDocuments.OpenItems payables(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOf) {
        return documents.openItems(false, asOf);
    }

    @GetMapping("/clients")
    @PreAuthorize("hasAuthority('CLIENT_VIEW') and hasAuthority('INVOICE_VIEW')")
    public NumaPage<NumaDocuments.PartySummary> clients(@RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return documents.parties(true, q, active, page, size);
    }

    @GetMapping("/vendors")
    @PreAuthorize("hasAuthority('VENDOR_VIEW') and hasAuthority('BILL_VIEW')")
    public NumaPage<NumaDocuments.PartySummary> vendors(@RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return documents.parties(false, q, active, page, size);
    }

    @GetMapping("/clients/{id}/overview")
    @PreAuthorize("hasAuthority('CLIENT_VIEW') and hasAuthority('INVOICE_VIEW')")
    public NumaDocuments.PartyOverview<NumaDocuments.SalesRow> client(@PathVariable UUID id) {
        return documents.client(id);
    }

    @GetMapping("/vendors/{id}/overview")
    @PreAuthorize("hasAuthority('VENDOR_VIEW') and hasAuthority('BILL_VIEW')")
    public NumaDocuments.PartyOverview<NumaDocuments.BillRow> vendor(@PathVariable UUID id) {
        return documents.vendor(id);
    }
}
