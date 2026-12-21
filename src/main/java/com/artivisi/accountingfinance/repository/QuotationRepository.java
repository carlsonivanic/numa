package com.artivisi.accountingfinance.repository;

import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.enums.QuotationStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuotationRepository extends JpaRepository<Quotation, UUID> {

    Optional<Quotation> findByQuotationNumber(String quotationNumber);

    /** Row lock: serialises status changes and conversion on double click. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT q FROM Quotation q WHERE q.quotationNumber = :number")
    Optional<Quotation> findByQuotationNumberForUpdate(@Param("number") String number);

    boolean existsByQuotationNumber(String quotationNumber);

    List<Quotation> findByClientId(UUID clientId);

    List<Quotation> findTop5ByClientIdOrderByQuotationDateDescQuotationNumberDesc(UUID clientId);

    @Query("SELECT q FROM Quotation q WHERE q.invoice.id = :invoiceId")
    Optional<Quotation> findByInvoiceId(@Param("invoiceId") UUID invoiceId);

    @Query("SELECT q FROM Quotation q WHERE " +
            "(:status IS NULL OR q.status = :status) AND " +
            "(:clientId IS NULL OR q.client.id = :clientId) " +
            "ORDER BY q.quotationDate DESC, q.quotationNumber DESC")
    Page<Quotation> findByFilters(
            @Param("status") QuotationStatus status,
            @Param("clientId") UUID clientId,
            Pageable pageable);

    @Query("SELECT q FROM Quotation q WHERE q.status = com.artivisi.accountingfinance.enums.QuotationStatus.SENT " +
            "AND q.validUntil < :today")
    List<Quotation> findExpired(@Param("today") LocalDate today);

    @Query("SELECT MAX(CAST(SUBSTRING(q.quotationNumber, LENGTH(:prefix) + 1) AS int)) " +
            "FROM Quotation q WHERE q.quotationNumber LIKE :prefix")
    Integer findMaxSequenceByPrefix(@Param("prefix") String prefix);
}
