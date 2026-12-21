package com.artivisi.accountingfinance.controller.api;

import com.artivisi.accountingfinance.dto.InvoiceLineRequest;
import com.artivisi.accountingfinance.dto.QuotationRejectRequest;
import com.artivisi.accountingfinance.dto.QuotationRequest;
import com.artivisi.accountingfinance.dto.QuotationResponse;
import com.artivisi.accountingfinance.entity.Client;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;
import com.artivisi.accountingfinance.enums.QuotationStatus;
import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.ClientService;
import com.artivisi.accountingfinance.service.ProductService;
import com.artivisi.accountingfinance.service.QuotationService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/quotations")
@Tag(name = "Quotations", description = "Surat Penawaran: draft, send, accept/reject, convert to invoice DRAFT, duplicate. Never posts journals")
@RequiredArgsConstructor
public class QuotationApiController {

    private final QuotationService quotationService;
    private final ClientService clientService;
    private final ProductService productService;

    @GetMapping
    @PreAuthorize("hasAuthority('SCOPE_invoices:read')")
    public ResponseEntity<Map<String, Object>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID clientId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        QuotationStatus s = status == null || status.isBlank() ? null : QuotationStatus.valueOf(status.toUpperCase());
        Page<Quotation> result = quotationService.findByFilters(s, clientId, PageRequest.of(page, size));
        return ResponseEntity.ok(Map.of(
                "items", result.getContent().stream().map(QuotationResponse::from).toList(),
                "totalElements", result.getTotalElements(),
                "totalPages", result.getTotalPages(),
                "currentPage", result.getNumber(),
                "pageSize", result.getSize()));
    }

    @GetMapping("/{number}")
    @PreAuthorize("hasAuthority('SCOPE_invoices:read')")
    public ResponseEntity<QuotationResponse> get(@PathVariable String number) {
        return ResponseEntity.ok(QuotationResponse.from(quotationService.findByNumber(number)));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_CREATE + "')")
    public ResponseEntity<QuotationResponse> create(@Valid @RequestBody QuotationRequest request) {
        Quotation created = quotationService.create(toEntity(request, request.quotationNumber()), buildLines(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(QuotationResponse.from(created));
    }

    @PutMapping("/{number}")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public ResponseEntity<QuotationResponse> update(@PathVariable String number, @Valid @RequestBody QuotationRequest request) {
        Quotation updated = quotationService.update(number, toEntity(request, number), buildLines(request));
        return ResponseEntity.ok(QuotationResponse.from(updated));
    }

    @DeleteMapping("/{number}")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public ResponseEntity<Void> delete(@PathVariable String number) {
        quotationService.delete(number);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{number}/send")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_SEND + "')")
    public ResponseEntity<QuotationResponse> send(@PathVariable String number) {
        return ResponseEntity.ok(QuotationResponse.from(quotationService.send(number)));
    }

    @PostMapping("/{number}/accept")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public ResponseEntity<QuotationResponse> accept(@PathVariable String number) {
        return ResponseEntity.ok(QuotationResponse.from(quotationService.accept(number)));
    }

    @PostMapping("/{number}/reject")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public ResponseEntity<QuotationResponse> reject(@PathVariable String number,
                                                    @RequestBody(required = false) QuotationRejectRequest request) {
        return ResponseEntity.ok(QuotationResponse.from(
                quotationService.reject(number, request == null ? null : request.reason())));
    }

    /** Creates a DRAFT invoice from the quotation (no journal) and returns its number. */
    @PostMapping("/{number}/convert")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_CREATE + "')")
    public ResponseEntity<Map<String, Object>> convert(@PathVariable String number) {
        Invoice invoice = quotationService.convertToInvoice(number);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "quotationNumber", number,
                "invoiceId", invoice.getId(),
                "invoiceNumber", invoice.getInvoiceNumber()));
    }

    @PostMapping("/{number}/duplicate")
    @PreAuthorize("hasAuthority('SCOPE_invoices:write') and hasAuthority('" + Permission.INVOICE_EDIT + "')")
    public ResponseEntity<QuotationResponse> duplicate(@PathVariable String number) {
        return ResponseEntity.status(HttpStatus.CREATED).body(QuotationResponse.from(quotationService.duplicate(number)));
    }

    private Quotation toEntity(QuotationRequest request, String number) {
        Quotation q = new Quotation();
        q.setQuotationNumber(number);
        q.setQuotationDate(request.quotationDate());
        q.setValidUntil(request.validUntil() != null ? request.validUntil()
                : quotationService.defaultValidUntil(request.quotationDate()));
        q.setSubject(request.subject());
        q.setIntro(request.intro());
        q.setTerms(request.terms());
        q.setNotes(request.notes());
        Client ref = new Client();
        ref.setId(resolveClient(request).getId());
        q.setClient(ref);
        return q;
    }

    private Client resolveClient(QuotationRequest request) {
        if (request.clientId() != null) {
            return clientService.findById(request.clientId());
        }
        if (request.clientCode() != null && !request.clientCode().isBlank()) {
            return clientService.findByCode(request.clientCode());
        }
        throw new IllegalArgumentException("Klien wajib diisi (clientId atau clientCode)");
    }

    private List<QuotationLine> buildLines(QuotationRequest request) {
        List<QuotationLine> lines = new ArrayList<>();
        if (request.lines() == null) {
            return lines;
        }
        for (InvoiceLineRequest req : request.lines()) {
            QuotationLine line = new QuotationLine();
            line.setDescription(req.description());
            line.setQuantity(req.quantity() != null ? req.quantity() : BigDecimal.ONE);
            line.setUnitPrice(req.unitPrice() != null ? req.unitPrice() : BigDecimal.ZERO);
            line.setTaxRate(req.taxRate());
            if (req.productId() != null) {
                line.setProduct(productService.findById(req.productId()).orElseThrow(
                        () -> new EntityNotFoundException("Produk tidak ditemukan: " + req.productId())));
            } else if (req.productCode() != null && !req.productCode().isBlank()) {
                line.setProduct(productService.findByCode(req.productCode()).orElseThrow(
                        () -> new EntityNotFoundException("Produk tidak ditemukan: " + req.productCode())));
            }
            line.calculateAmounts();
            lines.add(line);
        }
        return lines;
    }
}
