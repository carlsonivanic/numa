package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.entity.Client;
import com.artivisi.accountingfinance.entity.CompanyConfig;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.InvoiceLine;
import com.artivisi.accountingfinance.entity.Product;
import com.artivisi.accountingfinance.entity.Project;
import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;
import com.artivisi.accountingfinance.enums.QuotationStatus;
import com.artivisi.accountingfinance.repository.ClientRepository;
import com.artivisi.accountingfinance.repository.ProductRepository;
import com.artivisi.accountingfinance.repository.ProjectRepository;
import com.artivisi.accountingfinance.repository.QuotationRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Surat Penawaran. Not an accounting document: nothing here creates a journal or transaction.
 * Status rules (SPEC section 2) are enforced here; invalid actions throw IllegalStateException.
 * Actions are addressed by quotation number (the URL key).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class QuotationService {

    public static final String DEFAULT_INTRO =
            "Dengan hormat, bersama ini kami sampaikan penawaran harga sebagai berikut:";
    private static final int INVOICE_DUE_DAYS = 30;

    private final QuotationRepository quotationRepository;
    private final ClientRepository clientRepository;
    private final ProjectRepository projectRepository;
    private final ProductRepository productRepository;
    private final InvoiceService invoiceService;
    private final CompanyConfigService companyConfigService;

    // ---------- queries ----------

    public Quotation findByNumber(String number) {
        return quotationRepository.findByQuotationNumber(number)
                .orElseThrow(() -> new EntityNotFoundException("Penawaran tidak ditemukan: " + number));
    }

    public Quotation findById(UUID id) {
        return quotationRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Penawaran tidak ditemukan: " + id));
    }

    public Page<Quotation> findByFilters(QuotationStatus status, UUID clientId, Pageable pageable) {
        return quotationRepository.findByFilters(status, clientId, pageable);
    }

    public List<Quotation> findByClientId(UUID clientId) {
        return quotationRepository.findByClientId(clientId);
    }

    /** Latest 5 for the client detail page. */
    public List<Quotation> findRecentByClientId(UUID clientId) {
        return quotationRepository.findTop5ByClientIdOrderByQuotationDateDescQuotationNumberDesc(clientId);
    }

    /** Quotation an invoice came from, for the "Dari penawaran" link on invoice detail. */
    public Optional<Quotation> findByInvoiceId(UUID invoiceId) {
        return quotationRepository.findByInvoiceId(invoiceId);
    }

    // ---------- defaults (for the web form and the API) ----------

    public LocalDate defaultValidUntil(LocalDate quotationDate) {
        Integer days = companyConfigService.getConfig().getQuotationValidityDays();
        return quotationDate.plusDays(days == null ? 30 : days);
    }

    /** Unsaved DRAFT: today, valid-until, intro and terms from company config; client set when clientId is given. */
    public Quotation newDraftWithDefaults(UUID clientId) {
        CompanyConfig config = companyConfigService.getConfig();
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        Quotation q = new Quotation();
        q.setQuotationDate(today);
        q.setValidUntil(defaultValidUntil(today));
        q.setIntro(DEFAULT_INTRO);
        q.setTerms(config.getQuotationDefaultTerms());
        if (clientId != null) {
            q.setClient(clientRepository.findById(clientId)
                    .orElseThrow(() -> new EntityNotFoundException("Klien tidak ditemukan")));
        }
        return q;
    }

    // ---------- create / update / delete ----------

    @Transactional
    public Quotation create(Quotation quotation, List<QuotationLine> lines) {
        if (quotation.getQuotationNumber() == null || quotation.getQuotationNumber().isBlank()) {
            quotation.setQuotationNumber(generateNumber());
        } else if (quotationRepository.existsByQuotationNumber(quotation.getQuotationNumber())) {
            throw new IllegalArgumentException("Nomor penawaran sudah dipakai: " + quotation.getQuotationNumber());
        }
        if (quotation.getQuotationDate() == null) {
            quotation.setQuotationDate(LocalDate.now(ZoneId.systemDefault()));
        }
        if (quotation.getValidUntil() == null) {
            quotation.setValidUntil(defaultValidUntil(quotation.getQuotationDate()));
        }
        validateDates(quotation);
        resolveClient(quotation);
        resolveProject(quotation);
        quotation.setStatus(QuotationStatus.DRAFT);
        quotation.getLines().clear();
        attachLines(quotation, lines);
        return quotationRepository.save(quotation);
    }

    @Transactional
    public Quotation update(String number, Quotation updated, List<QuotationLine> lines) {
        Quotation existing = lock(number);
        requireStatus(existing, "Hanya penawaran berstatus Draf yang bisa diubah", QuotationStatus.DRAFT);

        String newNumber = updated.getQuotationNumber();
        if (newNumber != null && !newNumber.isBlank() && !newNumber.equals(existing.getQuotationNumber())) {
            if (quotationRepository.existsByQuotationNumber(newNumber)) {
                throw new IllegalArgumentException("Nomor penawaran sudah dipakai: " + newNumber);
            }
            existing.setQuotationNumber(newNumber);
        }
        if (updated.getClient() != null && updated.getClient().getId() != null) {
            existing.setClient(updated.getClient());
            resolveClient(existing);
        }
        existing.setProject(updated.getProject());
        resolveProject(existing);
        existing.setQuotationDate(updated.getQuotationDate());
        existing.setValidUntil(updated.getValidUntil());
        existing.setSubject(updated.getSubject());
        existing.setIntro(updated.getIntro());
        existing.setTerms(updated.getTerms());
        existing.setNotes(updated.getNotes());
        existing.setSignerName(updated.getSignerName());
        existing.setSignerTitle(updated.getSignerTitle());
        validateDates(existing);

        existing.getLines().clear();
        attachLines(existing, lines);
        return quotationRepository.save(existing);
    }

    @Transactional
    public void delete(String number) {
        Quotation q = lock(number);
        requireStatus(q, "Hanya penawaran berstatus Draf yang bisa dihapus", QuotationStatus.DRAFT);
        quotationRepository.delete(q);
    }

    // ---------- status transitions ----------

    @Transactional
    public Quotation send(String number) {
        Quotation q = lock(number);
        requireStatus(q, "Hanya penawaran berstatus Draf yang bisa dikirim", QuotationStatus.DRAFT);
        if (q.getLines().isEmpty()) {
            throw new IllegalStateException("Penawaran harus punya minimal 1 baris item sebelum dikirim");
        }
        q.setStatus(QuotationStatus.SENT);
        q.setSentAt(now());
        return quotationRepository.save(q);
    }

    @Transactional
    public Quotation accept(String number) {
        Quotation q = lock(number);
        requireStatus(q, "Hanya penawaran berstatus Terkirim atau Kedaluwarsa yang bisa diterima",
                QuotationStatus.SENT, QuotationStatus.EXPIRED);
        q.setStatus(QuotationStatus.ACCEPTED);
        q.setAcceptedAt(now());
        return quotationRepository.save(q);
    }

    @Transactional
    public Quotation reject(String number, String reason) {
        Quotation q = lock(number);
        requireStatus(q, "Hanya penawaran berstatus Terkirim atau Kedaluwarsa yang bisa ditolak",
                QuotationStatus.SENT, QuotationStatus.EXPIRED);
        q.setStatus(QuotationStatus.REJECTED);
        q.setRejectedAt(now());
        q.setRejectionReason(reason == null || reason.isBlank() ? null : reason.trim());
        return quotationRepository.save(q);
    }

    /** Creates a DRAFT invoice (no journal: DRAFT invoices post nothing) and marks the quotation ACCEPTED. */
    @Transactional
    public Invoice convertToInvoice(String number) {
        Quotation q = lock(number);
        if (q.getInvoice() != null) {
            throw new IllegalStateException("Penawaran " + number + " sudah dijadikan invoice "
                    + q.getInvoice().getInvoiceNumber());
        }
        requireStatus(q, "Hanya penawaran berstatus Terkirim, Diterima, atau Kedaluwarsa yang bisa dijadikan invoice",
                QuotationStatus.SENT, QuotationStatus.ACCEPTED, QuotationStatus.EXPIRED);

        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        Invoice invoice = new Invoice();
        invoice.setClient(q.getClient());
        invoice.setProject(q.getProject());
        invoice.setInvoiceDate(today);
        invoice.setDueDate(today.plusDays(INVOICE_DUE_DAYS));
        invoice.setNotes("Dari penawaran " + q.getQuotationNumber());
        invoice.setSignerName(q.getSignerName());
        invoice.setSignerTitle(q.getSignerTitle());

        List<InvoiceLine> lines = q.getLines().stream().map(src -> {
            InvoiceLine l = new InvoiceLine();
            l.setProduct(src.getProduct());
            l.setIncomeAccount(src.getIncomeAccount());
            l.setDescription(src.getDescription());
            l.setQuantity(src.getQuantity());
            l.setUnitPrice(src.getUnitPrice());
            l.setTaxRate(src.getTaxRate());
            return l;
        }).toList();

        Invoice saved = invoiceService.create(invoice, lines);

        q.setInvoice(saved);
        q.setStatus(QuotationStatus.ACCEPTED);
        if (q.getAcceptedAt() == null) {
            q.setAcceptedAt(now());
        }
        quotationRepository.save(q);
        return saved;
    }

    /** Revision: new DRAFT copy with a new number, today's date and a recalculated validity. Any status. */
    @Transactional
    public Quotation duplicate(String number) {
        Quotation src = findByNumber(number);
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        Quotation copy = new Quotation();
        copy.setClient(src.getClient());
        copy.setProject(src.getProject());
        copy.setQuotationDate(today);
        copy.setValidUntil(defaultValidUntil(today));
        copy.setSubject(src.getSubject());
        copy.setIntro(src.getIntro());
        copy.setTerms(src.getTerms());
        copy.setNotes(src.getNotes());
        copy.setSignerName(src.getSignerName());
        copy.setSignerTitle(src.getSignerTitle());
        List<QuotationLine> lines = src.getLines().stream().map(s -> {
            QuotationLine l = new QuotationLine();
            l.setProduct(s.getProduct());
            l.setIncomeAccount(s.getIncomeAccount());
            l.setDescription(s.getDescription());
            l.setQuantity(s.getQuantity());
            l.setUnitPrice(s.getUnitPrice());
            l.setTaxRate(s.getTaxRate());
            return l;
        }).toList();
        return create(copy, lines);
    }

    /** SENT with valid_until before {@code today} become EXPIRED. Returns the number changed. */
    @Transactional
    public int expireOverdue(LocalDate today) {
        List<Quotation> overdue = quotationRepository.findExpired(today);
        overdue.forEach(q -> q.setStatus(QuotationStatus.EXPIRED));
        quotationRepository.saveAll(overdue);
        return overdue.size();
    }

    // ---------- helpers ----------

    private Quotation lock(String number) {
        return quotationRepository.findByQuotationNumberForUpdate(number)
                .orElseThrow(() -> new EntityNotFoundException("Penawaran tidak ditemukan: " + number));
    }

    private void requireStatus(Quotation q, String message, QuotationStatus... allowed) {
        for (QuotationStatus s : allowed) {
            if (q.getStatus() == s) return;
        }
        throw new IllegalStateException(message + " (status saat ini: " + q.getStatus().getIndonesianName() + ")");
    }

    private void validateDates(Quotation q) {
        if (q.getValidUntil().isBefore(q.getQuotationDate())) {
            throw new IllegalArgumentException("Tanggal berlaku sampai tidak boleh sebelum tanggal penawaran");
        }
    }

    private LocalDateTime now() {
        return LocalDateTime.now(ZoneId.systemDefault());
    }

    /** The number the next quotation gets when the user gives none. */
    public String nextNumber() {
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        List<String> all = quotationRepository.findNumbersNewestFirst();
        String next = DocumentNumbers.next(all, all, today.getYear());
        if (next != null) {
            return next;
        }
        String prefix = "QUO-" + today.format(DateTimeFormatter.ofPattern("yyyyMM")) + "-";
        return prefix + String.format("%04d", DocumentNumbers.max(all, prefix) + 1);
    }

    private String generateNumber() {
        return nextNumber();
    }

    private void resolveClient(Quotation q) {
        if (q.getClient() == null || q.getClient().getId() == null) {
            throw new IllegalArgumentException("Klien wajib diisi");
        }
        Client client = clientRepository.findById(q.getClient().getId())
                .orElseThrow(() -> new EntityNotFoundException("Klien tidak ditemukan"));
        q.setClient(client);
    }

    private void resolveProject(Quotation q) {
        if (q.getProject() != null && q.getProject().getId() != null) {
            Project project = projectRepository.findById(q.getProject().getId())
                    .orElseThrow(() -> new EntityNotFoundException("Proyek tidak ditemukan"));
            q.setProject(project);
        } else {
            q.setProject(null);
        }
    }

    private void attachLines(Quotation q, List<QuotationLine> lines) {
        if (lines != null) {
            for (int i = 0; i < lines.size(); i++) {
                QuotationLine line = lines.get(i);
                line.setQuotation(q);
                line.setLineOrder(i);
                if (line.getProduct() != null && line.getProduct().getId() != null) {
                    Product p = productRepository.findById(line.getProduct().getId())
                            .orElseThrow(() -> new EntityNotFoundException("Produk tidak ditemukan"));
                    line.setProduct(p);
                } else {
                    line.setProduct(null);
                }
                q.getLines().add(line);
            }
        }
        q.recalculateFromLines();
    }
}
