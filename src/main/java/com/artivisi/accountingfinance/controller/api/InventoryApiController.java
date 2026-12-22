package com.artivisi.accountingfinance.controller.api;

import com.artivisi.accountingfinance.dto.InventoryBalanceResponse;
import com.artivisi.accountingfinance.dto.InventoryFifoLayerResponse;
import com.artivisi.accountingfinance.dto.InventoryMovementRequest;
import com.artivisi.accountingfinance.dto.InventoryTransactionResponse;
import com.artivisi.accountingfinance.entity.InventoryBalance;
import com.artivisi.accountingfinance.entity.InventoryTransaction;
import com.artivisi.accountingfinance.entity.InventoryTransactionType;
import com.artivisi.accountingfinance.service.InventoryService;
import com.artivisi.accountingfinance.service.ProductService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

@RestController
@RequestMapping("/api/inventory")
@Tag(name = "Inventory", description = "Inventory purchases, sales, adjustments, stock balances and FIFO layers")
@RequiredArgsConstructor
@Slf4j
public class InventoryApiController {

    private final InventoryService inventoryService;
    private final ProductService productService;

    @PostMapping("/purchases")
    @PreAuthorize("hasAuthority('SCOPE_inventory:write') and hasAuthority('INVENTORY_PURCHASE')")
    public ResponseEntity<InventoryTransactionResponse> purchase(@Valid @RequestBody InventoryMovementRequest r) {
        requireUnitCost(r);
        UUID product = productId(r);
        return created(record(() -> inventoryService.recordPurchase(product, date(r), r.quantity(), r.unitCost(),
                r.referenceNumber(), r.notes()), r.accountId()));
    }

    @PostMapping("/sales")
    @PreAuthorize("hasAuthority('SCOPE_inventory:write') and hasAuthority('INVENTORY_SALE')")
    public ResponseEntity<InventoryTransactionResponse> sale(@Valid @RequestBody InventoryMovementRequest r) {
        UUID product = productId(r);
        return created(record(() -> inventoryService.recordSale(product, date(r), r.quantity(), r.unitPrice(),
                r.referenceNumber(), r.notes()), r.accountId()));
    }

    @PostMapping("/adjustments")
    @PreAuthorize("hasAuthority('SCOPE_inventory:write') and hasAuthority('INVENTORY_ADJUST')")
    public ResponseEntity<InventoryTransactionResponse> adjustment(@Valid @RequestBody InventoryMovementRequest r) {
        boolean in = "IN".equalsIgnoreCase(r.direction());
        if (!in && !"OUT".equalsIgnoreCase(r.direction())) {
            throw new IllegalArgumentException("Arah penyesuaian wajib diisi: IN atau OUT");
        }
        if (r.notes() == null || r.notes().isBlank()) {
            throw new IllegalArgumentException("Alasan penyesuaian wajib diisi");
        }
        InventoryTransaction t;
        if (in) {
            requireUnitCost(r);
            t = inventoryService.recordAdjustmentIn(productId(r), date(r), r.quantity(), r.unitCost(),
                    r.referenceNumber(), r.notes());
        } else {
            t = inventoryService.recordAdjustmentOut(productId(r), date(r), r.quantity(),
                    r.referenceNumber(), r.notes());
        }
        return created(t);
    }

    @GetMapping("/transactions")
    @PreAuthorize("hasAuthority('SCOPE_inventory:read')")
    public ResponseEntity<Map<String, Object>> listTransactions(
            @RequestParam(required = false) UUID productId,
            @RequestParam(required = false) InventoryTransactionType transactionType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<InventoryTransaction> p = inventoryService.findTransactions(productId, transactionType, startDate,
                endDate, PageRequest.of(page, size));
        return ResponseEntity.ok(Map.of(
                "items", p.getContent().stream().map(InventoryTransactionResponse::from).toList(),
                "totalElements", p.getTotalElements(),
                "totalPages", p.getTotalPages(),
                "currentPage", p.getNumber(),
                "pageSize", p.getSize()));
    }

    @GetMapping("/transactions/{id}")
    @PreAuthorize("hasAuthority('SCOPE_inventory:read')")
    public ResponseEntity<InventoryTransactionResponse> getTransaction(@PathVariable UUID id) {
        return ResponseEntity.ok(InventoryTransactionResponse.from(inventoryService.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Transaksi tidak ditemukan: " + id))));
    }

    @GetMapping("/balances")
    @PreAuthorize("hasAuthority('SCOPE_inventory:read')")
    public ResponseEntity<Map<String, Object>> listBalances(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<InventoryBalance> p = inventoryService.findBalances(search, categoryId, PageRequest.of(page, size));
        return ResponseEntity.ok(Map.of(
                "items", p.getContent().stream().map(InventoryBalanceResponse::from).toList(),
                "totalElements", p.getTotalElements(),
                "totalPages", p.getTotalPages(),
                "currentPage", p.getNumber(),
                "pageSize", p.getSize(),
                "totalInventoryValue", inventoryService.getTotalInventoryValue()));
    }

    @GetMapping("/products/{productId}/fifo-layers")
    @PreAuthorize("hasAuthority('SCOPE_inventory:read')")
    public ResponseEntity<List<InventoryFifoLayerResponse>> fifoLayers(@PathVariable UUID productId) {
        productService.findById(productId)
                .orElseThrow(() -> new EntityNotFoundException("Produk tidak ditemukan: " + productId));
        return ResponseEntity.ok(inventoryService.getFifoLayers(productId).stream()
                .map(InventoryFifoLayerResponse::from).toList());
    }

    /** Without accountId the entry stays a draft. With it, a user who may post also saves the entry to the books. */
    private InventoryTransaction record(Supplier<InventoryTransaction> movement, UUID accountId) {
        if (accountId == null) {
            return movement.get();
        }
        boolean post = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(a -> "TRANSACTION_POST".equals(a.getAuthority()));
        return inventoryService.recordWithMoney(movement, accountId, post);
    }

    private ResponseEntity<InventoryTransactionResponse> created(InventoryTransaction t) {
        log.info("API: Inventory {} product={} qty={}", t.getTransactionType(), t.getProduct().getCode(), t.getQuantity());
        return ResponseEntity.status(HttpStatus.CREATED).body(InventoryTransactionResponse.from(t));
    }

    private static void requireUnitCost(InventoryMovementRequest r) {
        if (r.unitCost() == null) {
            throw new IllegalArgumentException("Harga satuan wajib diisi");
        }
    }

    private static LocalDate date(InventoryMovementRequest r) {
        return r.date() != null ? r.date() : LocalDate.now(ZoneId.systemDefault());
    }

    private UUID productId(InventoryMovementRequest r) {
        if (r.productId() != null) {
            return r.productId();
        }
        if (r.productCode() != null && !r.productCode().isBlank()) {
            return productService.findByCode(r.productCode()).orElseThrow(
                    () -> new EntityNotFoundException("Produk tidak ditemukan: " + r.productCode())).getId();
        }
        throw new IllegalArgumentException("Produk wajib dipilih: productId atau productCode");
    }
}
