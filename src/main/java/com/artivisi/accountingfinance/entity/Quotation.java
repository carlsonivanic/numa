package com.artivisi.accountingfinance.entity;

import com.artivisi.accountingfinance.enums.QuotationStatus;
import com.artivisi.accountingfinance.util.DisplayLabels;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.format.annotation.DateTimeFormat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "quotations")
@Getter
@Setter
@NoArgsConstructor
public class Quotation extends TimestampedEntity {

    @Size(max = 50, message = "Nomor penawaran maksimal 50 karakter")
    @Column(name = "quotation_number", nullable = false, unique = true, length = 50)
    private String quotationNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "id_client", nullable = false)
    private Client client;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "id_project")
    private Project project;

    @NotNull(message = "Tanggal penawaran wajib diisi")
    @Column(name = "quotation_date", nullable = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate quotationDate;

    @NotNull(message = "Tanggal berlaku sampai wajib diisi")
    @Column(name = "valid_until", nullable = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate validUntil;

    @Size(max = 255, message = "Perihal maksimal 255 karakter")
    @Column(name = "subject", length = 255)
    private String subject;

    @Column(name = "intro", columnDefinition = "TEXT")
    private String intro;

    @Column(name = "terms", columnDefinition = "TEXT")
    private String terms;

    /** Internal note: never printed. */
    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    /** Signer printed on the document; blank = company default. */
    @jakarta.validation.constraints.Size(max = 255)
    @Column(name = "signer_name", length = 255)
    private String signerName;

    @jakarta.validation.constraints.Size(max = 255)
    @Column(name = "signer_title", length = 255)
    private String signerTitle;

    @Column(name = "amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal amount = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private QuotationStatus status = QuotationStatus.DRAFT;

    @Column(name = "sent_at")
    private LocalDateTime sentAt;

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    @Column(name = "rejected_at")
    private LocalDateTime rejectedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    /** Invoice created by "Jadikan Invoice"; at most one per quotation. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "id_invoice")
    private Invoice invoice;

    @OneToMany(mappedBy = "quotation", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineOrder ASC")
    private List<QuotationLine> lines = new ArrayList<>();

    public boolean isDraft() {
        return status == QuotationStatus.DRAFT;
    }

    /** True when SENT and past valid_until, even before the daily scheduler flips it to EXPIRED. */
    public boolean isExpiredNow() {
        return status == QuotationStatus.SENT && validUntil != null
                && LocalDate.now(ZoneId.systemDefault()).isAfter(validUntil);
    }

    public BigDecimal getTotalAmount() {
        return amount.add(taxAmount);
    }

    public String getClientLabel() {
        if (client == null) return "";
        return DisplayLabels.codeName(client.getCode(), client.getName());
    }

    public void recalculateFromLines() {
        BigDecimal totalAmount = BigDecimal.ZERO;
        BigDecimal totalTax = BigDecimal.ZERO;
        for (QuotationLine line : lines) {
            line.calculateAmounts();
            totalAmount = totalAmount.add(line.getAmount());
            totalTax = totalTax.add(line.getTaxAmount());
        }
        this.amount = totalAmount;
        this.taxAmount = totalTax;
    }
}
