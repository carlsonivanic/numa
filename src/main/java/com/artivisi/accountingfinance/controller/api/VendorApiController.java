package com.artivisi.accountingfinance.controller.api;

import com.artivisi.accountingfinance.dto.VendorRequest;
import com.artivisi.accountingfinance.dto.VendorResponse;
import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.entity.Vendor;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.security.DataMaskingUtil;
import com.artivisi.accountingfinance.service.VendorService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/vendors")
@Tag(name = "Vendors", description = "Vendor master data: contact, bank, payee and withholding defaults")
@RequiredArgsConstructor
public class VendorApiController {

    private static final String READ = "hasAuthority('SCOPE_vendors:read')";
    private static final String WRITE = "hasAuthority('SCOPE_vendors:write')";

    private final VendorService vendorService;
    private final ChartOfAccountRepository chartOfAccountRepository;

    @GetMapping
    @PreAuthorize(READ)
    @Operation(summary = "List vendors, optionally filtered by active flag and a search on code, name or contact person")
    public Map<String, Object> list(
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<Vendor> vendors = vendorService.findByFilters(active, search, PageRequest.of(page, size));
        List<VendorResponse> items = vendors.getContent().stream().map(VendorResponse::from).toList();
        return Map.of(
                "items", items,
                "totalElements", vendors.getTotalElements(),
                "totalPages", vendors.getTotalPages(),
                "currentPage", vendors.getNumber(),
                "pageSize", vendors.getSize());
    }

    @GetMapping("/{id}")
    @PreAuthorize(READ)
    @Operation(summary = "Get a vendor")
    public VendorResponse get(@PathVariable UUID id) {
        return VendorResponse.from(vendorService.findById(id));
    }

    @PostMapping
    @PreAuthorize(WRITE + " and hasAuthority('VENDOR_CREATE')")
    @Operation(summary = "Create a vendor. Same rules as /api/withholding/payees (which edits the same vendors).")
    public ResponseEntity<VendorResponse> create(@Valid @RequestBody VendorRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(VendorResponse.from(vendorService.create(toVendor(request))));
    }

    @PutMapping("/{id}")
    @PreAuthorize(WRITE + " and hasAuthority('VENDOR_EDIT')")
    @Operation(summary = "Replace a vendor's fields (omitted optional fields are cleared)",
            description = "A Bearer token replaces the vendor. A web session keeps the stored NPWP, NIK, bank, "
                    + "address and notes when they are omitted; an empty string clears them.")
    public VendorResponse update(@PathVariable UUID id, @Valid @RequestBody VendorRequest request,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        Vendor vendor = toVendor(request);
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            keepStored(vendor, vendorService.findById(id));
        }
        return VendorResponse.from(vendorService.update(id, vendor));
    }

    /** null = not sent: keep. An empty string was sent: clear. */
    private static void keepStored(Vendor v, Vendor stored) {
        v.setNpwp(kept(v.getNpwp(), stored.getNpwp()));
        v.setNik(kept(v.getNik(), stored.getNik()));
        v.setBankName(kept(v.getBankName(), stored.getBankName()));
        v.setBankAccountNumber(kept(v.getBankAccountNumber(), stored.getBankAccountNumber()));
        v.setBankAccountName(kept(v.getBankAccountName(), stored.getBankAccountName()));
        v.setAddress(kept(v.getAddress(), stored.getAddress()));
        v.setNotes(kept(v.getNotes(), stored.getNotes()));
    }

    private static String kept(String sent, String stored) {
        if (sent == null) {
            return stored;
        }
        return sent.isBlank() ? null : sent;
    }

    @PostMapping("/{id}/activate")
    @PreAuthorize(WRITE + " and hasAuthority('VENDOR_EDIT')")
    @Operation(summary = "Activate a vendor")
    public VendorResponse activate(@PathVariable UUID id) {
        vendorService.activate(id);
        return VendorResponse.from(vendorService.findById(id));
    }

    @PostMapping("/{id}/deactivate")
    @PreAuthorize(WRITE + " and hasAuthority('VENDOR_DELETE')")
    @Operation(summary = "Deactivate a vendor")
    public VendorResponse deactivate(@PathVariable UUID id) {
        vendorService.deactivate(id);
        return VendorResponse.from(vendorService.findById(id));
    }

    private Vendor toVendor(VendorRequest r) {
        DataMaskingUtil.requireUnmasked(r.npwp(), "NPWP");
        DataMaskingUtil.requireUnmasked(r.nik(), "NIK");
        DataMaskingUtil.requireUnmasked(r.bankAccountNumber(), "bank account number");
        Vendor v = new Vendor();
        v.setCode(r.code());
        v.setName(r.name());
        v.setContactPerson(r.contactPerson());
        v.setEmail(r.email());
        v.setPhone(r.phone());
        v.setAddress(r.address());
        v.setNotes(r.notes());
        v.setNpwp(r.npwp());
        v.setNitku(r.nitku());
        v.setNik(r.nik());
        v.setIdType(r.idType() != null ? r.idType() : "TIN");
        v.setPayeeType(r.payeeType());
        v.setDefaultWithholding(r.defaultWithholding());
        v.setDefaultTaxObjectCode(r.defaultTaxObjectCode());
        v.setCountryCode(r.countryCode());
        v.setForeignTin(r.foreignTin());
        v.setTreatyRate(r.treatyRate());
        v.setDgtFormNumber(r.dgtFormNumber());
        v.setDgtValidUntil(r.dgtValidUntil());
        v.setPaymentTermDays(r.paymentTermDays());
        v.setBankName(r.bankName());
        v.setBankAccountNumber(r.bankAccountNumber());
        v.setBankAccountName(r.bankAccountName());
        if (r.defaultExpenseAccountCode() != null && !r.defaultExpenseAccountCode().isBlank()) {
            ChartOfAccount account = chartOfAccountRepository.findByAccountCode(r.defaultExpenseAccountCode())
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Akun beban tidak ditemukan: " + r.defaultExpenseAccountCode()));
            v.setDefaultExpenseAccount(account);
        }
        return v;
    }
}
