package com.artivisi.accountingfinance.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Create/update body. Client by clientId or clientCode; validUntil defaults from company settings. */
public record QuotationRequest(
    UUID clientId,
    String clientCode,
    @Size(max = 50, message = "Nomor penawaran maksimal 50 karakter") String quotationNumber,
    @NotNull(message = "Tanggal penawaran wajib diisi") LocalDate quotationDate,
    LocalDate validUntil,
    @Size(max = 255, message = "Perihal maksimal 255 karakter") String subject,
    String intro,
    String terms,
    String notes,
    @Valid List<InvoiceLineRequest> lines
) {}
