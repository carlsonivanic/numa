package com.artivisi.accountingfinance.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Shared body for purchases, sales and adjustments. productId or productCode; date defaults to today; direction (IN|OUT) only for adjustments; accountId only for purchases and sales. */
public record InventoryMovementRequest(
    UUID productId,
    String productCode,
    LocalDate date,
    @NotNull(message = "Kuantitas wajib diisi") @Positive(message = "Kuantitas harus lebih dari 0") BigDecimal quantity,
    @PositiveOrZero(message = "Harga satuan tidak boleh negatif") BigDecimal unitCost,
    @PositiveOrZero(message = "Harga jual tidak boleh negatif") BigDecimal unitPrice,
    String referenceNumber,
    String notes,
    String direction,
    /* Cash or bank account that pays (purchase) or receives (sale). */
    UUID accountId
) {}
