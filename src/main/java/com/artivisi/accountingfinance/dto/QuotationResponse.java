package com.artivisi.accountingfinance.dto;

import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record QuotationResponse(
    UUID id,
    String quotationNumber,
    UUID clientId,
    String clientCode,
    String clientName,
    LocalDate quotationDate,
    LocalDate validUntil,
    String subject,
    String intro,
    String terms,
    String notes,
    BigDecimal amount,
    BigDecimal taxAmount,
    BigDecimal totalAmount,
    String status,
    LocalDateTime sentAt,
    LocalDateTime acceptedAt,
    LocalDateTime rejectedAt,
    String rejectionReason,
    UUID invoiceId,
    String invoiceNumber,
    LocalDateTime createdAt,
    List<Line> lines
) {
    public record Line(UUID id, String description, BigDecimal quantity, BigDecimal unitPrice, BigDecimal taxRate,
                       BigDecimal taxAmount, BigDecimal amount, UUID productId, String productCode) {
        static Line from(QuotationLine l) {
            return new Line(l.getId(), l.getDescription(), l.getQuantity(), l.getUnitPrice(), l.getTaxRate(),
                    l.getTaxAmount(), l.getAmount(),
                    l.getProduct() != null ? l.getProduct().getId() : null,
                    l.getProduct() != null ? l.getProduct().getCode() : null);
        }
    }

    public static QuotationResponse from(Quotation q) {
        var inv = q.getInvoice();
        return new QuotationResponse(q.getId(), q.getQuotationNumber(),
                q.getClient().getId(), q.getClient().getCode(), q.getClient().getName(),
                q.getQuotationDate(), q.getValidUntil(), q.getSubject(), q.getIntro(), q.getTerms(), q.getNotes(),
                q.getAmount(), q.getTaxAmount(), q.getTotalAmount(), q.getStatus().name(),
                q.getSentAt(), q.getAcceptedAt(), q.getRejectedAt(), q.getRejectionReason(),
                inv != null ? inv.getId() : null, inv != null ? inv.getInvoiceNumber() : null,
                q.getCreatedAt(), q.getLines().stream().map(Line::from).toList());
    }
}
