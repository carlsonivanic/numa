package com.artivisi.accountingfinance.search;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import com.artivisi.accountingfinance.search.SearchResponse.Group;
import com.artivisi.accountingfinance.search.SearchResponse.Item;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
@DisplayName("GlobalSearchService Integration Tests")
class GlobalSearchServiceTest {

    // V800 / V904 seed: account 1.1.03 'Bank BNI', template e0000000-...-001
    private static final String TEMPLATE_ID = "e0000000-0000-0000-0000-000000000001";
    private static final UUID TRANSACTION_ID = UUID.randomUUID();

    private static final Set<String> ADMIN = Set.of("ACCOUNT_VIEW", "TRANSACTION_VIEW", "TEMPLATE_VIEW",
            "PAYROLL_VIEW", "DASHBOARD_VIEW", "TRANSACTION_CREATE", "INVOICE_CREATE", "CLIENT_CREATE");
    private static final Set<String> EMPLOYEE = Set.of("OWN_PAYSLIP_VIEW", "OWN_PROFILE_VIEW");

    @Autowired
    private GlobalSearchService service;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void data() {
        jdbc.update("""
                INSERT INTO transactions (id, transaction_number, transaction_date, id_journal_template, amount,
                    description, reference_number, status, posted_at, posted_by, created_at, updated_at)
                VALUES (?, 'TRX-GS-0001', DATE '2025-10-25', ?, 7464600, 'Gaji Oktober Budi', 'REF-GS-1', 'POSTED',
                    NOW(), 'test', NOW(), NOW())""", TRANSACTION_ID, UUID.fromString(TEMPLATE_ID));
        jdbc.update("""
                INSERT INTO journal_templates (id, template_name, category, cash_flow_category, template_type,
                    is_system, active, version)
                VALUES (?, 'Penjualan Barang Dagang GS', 'TRANSFER', 'OPERATING', 'SIMPLE', FALSE, TRUE, 1)""",
                UUID.randomUUID());
    }

    private static List<Item> items(SearchResponse r, String type) {
        return r.groups().stream().filter(g -> g.type().equals(type)).flatMap(g -> g.items().stream()).toList();
    }

    private static List<String> types(SearchResponse r) {
        return r.groups().stream().map(Group::type).toList();
    }

    @Test
    @DisplayName("empty query returns only quick actions the user may do")
    void emptyQueryReturnsActionsOnly() {
        SearchResponse r = service.search("", ADMIN);
        assertThat(types(r)).containsExactly("ACTION");
        assertThat(items(r, "ACTION")).extracting(Item::url)
                .containsExactly("/transactions/new", "/transactions/journal-entry/new", "/quotations/new", "/invoices/new", "/clients/new");
        assertThat(service.search("", EMPLOYEE).groups()).isEmpty();
    }

    @Test
    @DisplayName("gaji finds the Penggajian page first and the salary transaction")
    void gajiFindsPayrollPage() {
        SearchResponse r = service.search("gaji", ADMIN);
        assertThat(r.query()).isEqualTo("gaji");
        Item first = r.groups().get(0).items().get(0);
        assertThat(first.type()).isEqualTo("PAGE");
        assertThat(first.title()).isEqualTo("Penggajian");
        assertThat(first.url()).isEqualTo("/payroll");
        assertThat(first.matched()).containsExactly("gaji");
        assertThat(items(r, "TRANSACTION")).extracting(Item::id).contains(TRANSACTION_ID.toString());
    }

    @Test
    @DisplayName("exact account code ranks first with score 1.0")
    void accountCodeRanksFirst() {
        SearchResponse r = service.search("1.1.03", ADMIN);
        Item first = r.groups().get(0).items().get(0);
        assertThat(first.type()).isEqualTo("ACCOUNT");
        assertThat(first.title()).isEqualTo("1.1.03 Bank BNI");
        assertThat(first.score()).isEqualTo(1.0);
    }

    @Test
    @DisplayName("amount 7.464.600 and 7,46jt find the transaction")
    void amountFindsTransaction() {
        for (String q : List.of("7.464.600", "7464600", "7,46jt")) {
            SearchResponse r = service.search(q, ADMIN);
            assertThat(items(r, "TRANSACTION")).as(q).extracting(Item::url)
                    .contains("/transactions/" + TRANSACTION_ID);
        }
        Item hit = items(service.search("7.464.600", ADMIN), "TRANSACTION").get(0);
        assertThat(hit.title()).isEqualTo("Gaji Oktober Budi");
        assertThat(hit.subtitle()).isEqualTo("TRX-GS-0001 · 2025-10-25 · Rp 7.464.600");
    }

    @Test
    @DisplayName("the kind of record is part of the match: transaksi budi")
    void typeWordFindsTransaction() {
        for (String q : List.of("transaksi budi", "cari transaksi gaji budi", "payment budi")) {
            assertThat(items(service.search(q, ADMIN), "TRANSACTION")).as(q).extracting(Item::title).contains("Gaji Oktober Budi");
        }
    }

    @Test
    @DisplayName("typo pnjualan finds the Penjualan template")
    void typoFindsTemplate() {
        SearchResponse r = service.search("pnjualan", ADMIN);
        assertThat(items(r, "TEMPLATE")).extracting(Item::title).contains("Penjualan Barang Dagang GS");
    }

    @Test
    @DisplayName("employee role gets no ACCOUNT or TRANSACTION results and no admin pages")
    void employeeSeesNoRecords() {
        for (String q : List.of("gaji", "1.1.03", "7.464.600", "bank", "penjualan")) {
            SearchResponse r = service.search(q, EMPLOYEE);
            assertThat(types(r)).as(q).isSubsetOf("PAGE", "ACTION");
            assertThat(items(r, "PAGE")).as(q).extracting(Item::url)
                    .isSubsetOf("/self-service/payslips", "/self-service/bukti-potong", "/self-service/profile",
                            "/settings/mfa", "/account/password");
        }
        assertThat(items(service.search("gaji", EMPLOYEE), "PAGE")).extracting(Item::title).contains("Slip Gaji Saya");
    }

    @Test
    @DisplayName("LIKE wildcards in the query are matched literally")
    void wildcardsAreEscaped() {
        assertThat(service.search("%%%", ADMIN).groups()).isEmpty();
        assertThat(GlobalSearchService.escapeLike("a%b_c\\")).isEqualTo("a\\%b\\_c\\\\");
    }

    @Test
    @DisplayName("result limits: max 5 per record group, 30 total")
    void limits() {
        SearchResponse r = service.search("bank", ADMIN);
        r.groups().forEach(g -> assertThat(g.items().size()).isLessThanOrEqualTo(g.type().equals("PAGE") ? 6 : 5));
        assertThat(r.groups().stream().mapToInt(g -> g.items().size()).sum()).isLessThanOrEqualTo(30);
    }
}
