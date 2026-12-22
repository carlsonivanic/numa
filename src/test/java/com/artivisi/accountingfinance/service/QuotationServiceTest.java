package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import com.artivisi.accountingfinance.entity.Client;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;
import com.artivisi.accountingfinance.enums.InvoiceStatus;
import com.artivisi.accountingfinance.enums.QuotationStatus;
import com.artivisi.accountingfinance.repository.ClientRepository;
import com.artivisi.accountingfinance.repository.JournalEntryRepository;
import com.artivisi.accountingfinance.repository.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
@DisplayName("QuotationService Integration Tests")
class QuotationServiceTest {

    @Autowired private QuotationService service;
    @Autowired private ClientRepository clientRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private JournalEntryRepository journalEntryRepository;

    private Client client;

    @BeforeEach
    void setUp() {
        client = new Client();
        client.setCode("CLI-QUO-" + System.nanoTime());
        client.setName("Klien Penawaran");
        client = clientRepository.save(client);
    }

    private QuotationLine line(String desc, String qty, String price, String taxRate) {
        QuotationLine l = new QuotationLine();
        l.setDescription(desc);
        l.setQuantity(new BigDecimal(qty));
        l.setUnitPrice(new BigDecimal(price));
        l.setTaxRate(taxRate == null ? null : new BigDecimal(taxRate));
        return l;
    }

    private Quotation create() {
        Quotation q = service.newDraftWithDefaults(client.getId());
        return service.create(q, List.of(line("Jasa A", "2", "1000000", "11"), line("Jasa B", "1", "500000", null)));
    }

    @Test
    @DisplayName("create: auto number QUO-YYYYMM-NNNN, defaults, totals, DRAFT")
    void createNumbersAndTotals() {
        Quotation q = create();
        String prefix = "QUO-" + LocalDate.now(ZoneId.systemDefault()).format(java.time.format.DateTimeFormatter.ofPattern("yyyyMM")) + "-";
        assertThat(q.getQuotationNumber()).startsWith(prefix).hasSize(prefix.length() + 4);
        assertThat(q.getStatus()).isEqualTo(QuotationStatus.DRAFT);
        assertThat(q.getAmount()).isEqualByComparingTo("2500000");
        assertThat(q.getTaxAmount()).isEqualByComparingTo("220000");
        assertThat(q.getIntro()).isEqualTo(QuotationService.DEFAULT_INTRO);
        assertThat(q.getValidUntil()).isEqualTo(q.getQuotationDate().plusDays(30));
        assertThat(create().getQuotationNumber()).isNotEqualTo(q.getQuotationNumber());
    }

    @Test
    @DisplayName("create rejects duplicate manual number and valid_until before date")
    void createValidation() {
        Quotation q = create();
        Quotation dup = service.newDraftWithDefaults(client.getId());
        dup.setQuotationNumber(q.getQuotationNumber());
        assertThatThrownBy(() -> service.create(dup, List.of())).isInstanceOf(IllegalArgumentException.class);

        Quotation bad = service.newDraftWithDefaults(client.getId());
        bad.setValidUntil(bad.getQuotationDate().minusDays(1));
        assertThatThrownBy(() -> service.create(bad, List.of())).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("send needs lines; edit/delete only DRAFT")
    void draftRules() {
        Quotation empty = service.create(service.newDraftWithDefaults(client.getId()), List.of());
        assertThatThrownBy(() -> service.send(empty.getQuotationNumber()))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("at least one line");

        Quotation q = create();
        service.send(q.getQuotationNumber());
        assertThat(service.findByNumber(q.getQuotationNumber()).getSentAt()).isNotNull();
        assertThatThrownBy(() -> service.update(q.getQuotationNumber(), q, List.of()))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("only a draft quote");
        assertThatThrownBy(() -> service.delete(q.getQuotationNumber())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.send(q.getQuotationNumber())).isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("accept/reject only from SENT or EXPIRED")
    void acceptReject() {
        Quotation q = create();
        assertThatThrownBy(() -> service.accept(q.getQuotationNumber())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.reject(q.getQuotationNumber(), null)).isInstanceOf(IllegalStateException.class);

        service.send(q.getQuotationNumber());
        Quotation rejected = service.reject(q.getQuotationNumber(), " harga terlalu tinggi ");
        assertThat(rejected.getStatus()).isEqualTo(QuotationStatus.REJECTED);
        assertThat(rejected.getRejectionReason()).isEqualTo("harga terlalu tinggi");
        assertThatThrownBy(() -> service.accept(q.getQuotationNumber())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.convertToInvoice(q.getQuotationNumber())).isInstanceOf(IllegalStateException.class);

        Quotation q2 = create();
        service.send(q2.getQuotationNumber());
        assertThat(service.accept(q2.getQuotationNumber()).getAcceptedAt()).isNotNull();
    }

    @Test
    @DisplayName("convert: DRAFT invoice with same lines/totals, no journal, second convert refused")
    void convert() {
        Quotation q = create();
        assertThatThrownBy(() -> service.convertToInvoice(q.getQuotationNumber()))
                .isInstanceOf(IllegalStateException.class);
        service.send(q.getQuotationNumber());
        long tx = transactionRepository.count();
        long je = journalEntryRepository.count();

        Invoice inv = service.convertToInvoice(q.getQuotationNumber());

        assertThat(inv.getStatus()).isEqualTo(InvoiceStatus.DRAFT);
        assertThat(inv.getClient().getId()).isEqualTo(client.getId());
        assertThat(inv.getLines()).hasSize(2);
        assertThat(inv.getLines().get(0).getDescription()).isEqualTo("Jasa A");
        assertThat(inv.getAmount()).isEqualByComparingTo(q.getAmount());
        assertThat(inv.getTaxAmount()).isEqualByComparingTo(q.getTaxAmount());
        assertThat(inv.getNotes()).isEqualTo("From quote " + q.getQuotationNumber());
        assertThat(inv.getDueDate()).isEqualTo(inv.getInvoiceDate().plusDays(30));
        assertThat(transactionRepository.count()).isEqualTo(tx);
        assertThat(journalEntryRepository.count()).isEqualTo(je);

        Quotation after = service.findByNumber(q.getQuotationNumber());
        assertThat(after.getStatus()).isEqualTo(QuotationStatus.ACCEPTED);
        assertThat(after.getAcceptedAt()).isNotNull();
        assertThat(service.findByInvoiceId(inv.getId())).get().extracting(Quotation::getId).isEqualTo(q.getId());
        assertThatThrownBy(() -> service.convertToInvoice(q.getQuotationNumber()))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("is already invoice");
    }

    @Test
    @DisplayName("duplicate: new DRAFT number, today, lines copied, from any status")
    void duplicate() {
        Quotation q = create();
        service.send(q.getQuotationNumber());
        service.reject(q.getQuotationNumber(), null);
        Quotation copy = service.duplicate(q.getQuotationNumber());
        assertThat(copy.getQuotationNumber()).isNotEqualTo(q.getQuotationNumber());
        assertThat(copy.getStatus()).isEqualTo(QuotationStatus.DRAFT);
        assertThat(copy.getLines()).hasSize(2);
        assertThat(copy.getAmount()).isEqualByComparingTo(q.getAmount());
        assertThat(copy.getInvoice()).isNull();
        assertThat(copy.getQuotationDate()).isEqualTo(LocalDate.now(ZoneId.systemDefault()));
    }

    @Test
    @DisplayName("expireOverdue flips only SENT past valid_until")
    void expire() {
        Quotation sent = create();
        service.send(sent.getQuotationNumber());
        Quotation draft = create();
        LocalDate future = sent.getValidUntil().plusDays(1);

        assertThat(sent.isExpiredNow()).isFalse();
        int n = service.expireOverdue(future);
        assertThat(n).isGreaterThanOrEqualTo(1);
        assertThat(service.findByNumber(sent.getQuotationNumber()).getStatus()).isEqualTo(QuotationStatus.EXPIRED);
        assertThat(service.findByNumber(draft.getQuotationNumber()).getStatus()).isEqualTo(QuotationStatus.DRAFT);
        assertThat(service.expireOverdue(future)).isZero();
        // expired can still be accepted
        assertThat(service.accept(sent.getQuotationNumber()).getStatus()).isEqualTo(QuotationStatus.ACCEPTED);
    }
}
