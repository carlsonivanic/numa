package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.entity.Client;
import com.artivisi.accountingfinance.entity.CompanyConfig;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.Quotation;
import com.artivisi.accountingfinance.entity.QuotationLine;
import com.artivisi.accountingfinance.enums.InvoiceStatus;
import com.artivisi.accountingfinance.enums.QuotationStatus;
import com.artivisi.accountingfinance.functional.service.ServiceTestDataInitializer;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.repository.CompanyConfigRepository;
import com.artivisi.accountingfinance.repository.InvoiceRepository;
import com.artivisi.accountingfinance.repository.QuotationRepository;
import com.artivisi.accountingfinance.service.ClientService;
import com.artivisi.accountingfinance.service.QuotationService;
import com.artivisi.accountingfinance.ui.PlaywrightTestBase;
import com.microsoft.playwright.APIResponse;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.RequestOptions;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Surat Penawaran web flow: create with two lines, send, convert to invoice, reject, print,
 * and the state guards. Each test creates its own client so assertions stay exact in the shared database.
 */
@DisplayName("Quotation Controller Tests")
@Import(ServiceTestDataInitializer.class)
class QuotationControllerFunctionalTest extends PlaywrightTestBase {

    private static final Path SHOTS = Paths.get("docs", "quotation", "screenshots");
    private static final String INTERNAL_NOTE = "CATATAN-INTERNAL-RAHASIA";

    @Autowired private QuotationService quotationService;
    @Autowired private QuotationRepository quotationRepository;
    @Autowired private InvoiceRepository invoiceRepository;
    @Autowired private ClientService clientService;
    @Autowired private CompanyConfigRepository companyConfigRepository;
    @Autowired private ChartOfAccountRepository chartOfAccountRepository;

    private CompanyConfigSnapshot companyConfigSnapshot;
    private Client client;
    private String csrfHeader;
    private String csrfToken;

    @BeforeEach
    void setupAndLogin() {
        companyConfigSnapshot = CompanyConfigSnapshot.capture(companyConfigRepository);
        client = createClient();
        loginAsAdmin();
        csrfHeader = page.locator("meta[name='_csrf_header']").getAttribute("content");
        csrfToken = page.locator("meta[name='_csrf']").getAttribute("content");
    }

    @AfterEach
    void restoreCompanyConfig() {
        companyConfigSnapshot.restore(companyConfigRepository, chartOfAccountRepository);
    }

    @Test
    @DisplayName("Create with two lines, send, then convert to a DRAFT invoice with the same lines")
    void shouldCreateSendAndConvertToInvoice() {
        navigateTo("/quotations/new?client=" + client.getId());
        waitForPageLoad();
        assertThat(page.locator("#clientLabel")).hasValue(client.getCode() + " - " + client.getName());
        assertThat(page.locator("#intro")).containsText("Dengan hormat");
        assertThat(page.locator("#validUntil")).hasValue(LocalDate.now().plusDays(30).toString());

        // "Berlaku sampai" follows the date until the user edits it
        page.fill("#quotationDate", LocalDate.now().plusDays(10).toString());
        assertThat(page.locator("#validUntil")).hasValue(LocalDate.now().plusDays(40).toString());

        page.fill("#subject", "Pengembangan aplikasi");
        page.fill("#terms", "Pembayaran 50% di muka\nGaransi 30 hari");
        page.fill("#notes", INTERNAL_NOTE);
        page.fill("#signerName", "Siti Rahma");
        page.fill("#signerTitle", "Manajer Penjualan");

        page.click("#btn-add-line");
        page.fill("#quo-lineDescription-0", "Analisis kebutuhan");
        page.fill("#quo-lineQuantity-0", "2");
        page.fill("#quo-lineUnitPrice-0", "1000000");
        page.fill("#quo-lineTaxRate-0", "11");
        page.click("#btn-add-line");
        page.fill("#quo-lineDescription-1", "Pengembangan");
        page.fill("#quo-lineQuantity-1", "1");
        page.fill("#quo-lineUnitPrice-1", "3000000");
        assertThat(page.locator("[data-testid='grand-total']")).hasText("Rp 5.220.000");

        page.click("#btn-simpan");
        waitForPageLoad();

        assertThat(page.locator("[data-testid='flash-success']")).containsText("Penawaran berhasil dibuat");
        assertThat(page.locator("[data-testid='quotation-status']")).hasText("Draf");
        assertThat(page.locator("[data-testid='line-row']")).hasCount(2);
        String number = page.locator("h2.font-mono").textContent().trim();
        assertTrue(number.matches("QUO-\\d{6}-\\d{4}"), number);

        page.click("#form-send button");
        page.click("#n-confirm [data-confirm-ok]");
        waitForPageLoad();
        assertThat(page.locator("[data-testid='quotation-status']")).hasText("Terkirim");

        page.click("#form-convert button");
        page.click("#n-confirm [data-confirm-ok]");
        waitForPageLoad();
        assertTrue(page.url().contains("/invoices/INV-"), page.url());
        assertThat(page.locator("[data-testid='invoice-status']")).hasText("Draft");
        assertThat(page.locator("[data-testid='source-quotation']")).containsText(number);
        assertThat(page.locator("tbody tr", new Page.LocatorOptions().setHasText("Analisis kebutuhan"))).hasCount(1);
        assertThat(page.locator("tbody tr", new Page.LocatorOptions().setHasText("Pengembangan"))).hasCount(1);

        Quotation saved = quotationService.findByNumber(number);
        assertEquals(QuotationStatus.ACCEPTED, saved.getStatus());
        assertNotNull(saved.getInvoice());
        Invoice invoice = invoiceRepository.findById(saved.getInvoice().getId()).orElseThrow();
        assertEquals(InvoiceStatus.DRAFT, invoice.getStatus());
        assertEquals("Siti Rahma", invoice.getSignerName());
        assertEquals("Manajer Penjualan", invoice.getSignerTitle());
        assertEquals(0, new BigDecimal("5220000").compareTo(invoice.getTotalAmount()));

        // back on the quotation: ACCEPTED, link to the invoice, no second convert
        navigateTo("/quotations/" + number);
        assertThat(page.locator("[data-testid='quotation-status']")).hasText("Diterima");
        assertThat(page.locator("[data-testid='invoice-link']")).hasText(invoice.getInvoiceNumber());
        assertEquals(0, page.locator("#form-convert").count());
        assertEquals(1, page.locator("#form-duplicate").count());
    }

    @Test
    @DisplayName("Reject a sent quotation with a reason; further actions are refused with a flash error")
    void shouldRejectSentQuotation() {
        Quotation q = quotationService.send(createQuotation("Ditolak").getQuotationNumber());

        navigateTo("/quotations/" + q.getQuotationNumber());
        page.click("#btn-reject");
        page.fill("#reason", "Anggaran belum tersedia");
        page.click("#btn-reject-confirm");
        waitForPageLoad();

        assertThat(page.locator("[data-testid='flash-success']")).containsText("ditolak");
        assertThat(page.locator("[data-testid='quotation-status']")).hasText("Ditolak");
        assertThat(page.locator("[data-testid='quotation-detail']")).containsText("Anggaran belum tersedia");
        assertEquals(0, page.locator("#form-convert").count());
        assertEquals(0, page.locator("#btn-reject").count());

        // The service guard shows as a flash error, not a 500
        APIResponse response = page.request().post(baseUrl() + "/quotations/" + q.getQuotationNumber() + "/convert",
                RequestOptions.create().setHeader(csrfHeader, csrfToken));
        assertEquals(baseUrl() + "/quotations/" + q.getQuotationNumber(), response.url());
        page.setContent(response.text());
        assertThat(page.locator("[data-testid='flash-error']")).not().isEmpty();
        assertEquals(QuotationStatus.REJECTED, quotationService.findByNumber(q.getQuotationNumber()).getStatus());
    }

    @Test
    @DisplayName("Print page shows PENAWARAN HARGA, validity, terms with line breaks and no internal note or status")
    void shouldPrintLetter() {
        CompanyConfig config = companyConfigRepository.findFirst().orElseThrow();
        config.setSigningOfficerName("Budi Santoso");
        config.setSigningOfficerTitle("Direktur");
        companyConfigRepository.save(config);
        Quotation q = quotationService.send(createQuotation("Cetak").getQuotationNumber());

        navigateTo("/quotations/" + q.getQuotationNumber() + "/print");
        waitForPageLoad();

        assertThat(page.locator(".report-title")).hasText("PENAWARAN HARGA");
        assertThat(page.locator(".meta-table")).containsText("Berlaku sampai");
        assertThat(page.locator(".addressee")).containsText(client.getName());
        assertThat(page.locator(".terms .body")).containsText("Garansi 30 hari");
        assertThat(page.locator(".terms .body")).hasCSS("white-space", "pre-line");
        assertThat(page.locator(".signature-box")).containsText("Hormat kami,");
        assertThat(page.locator(".signature-box .name")).hasText("Budi Santoso");
        assertThat(page.locator(".signature-box .title")).hasText("Direktur");
        String text = page.locator("body").innerText();
        assertFalse(text.contains(INTERNAL_NOTE), "internal note must never print");
        assertFalse(text.contains("Terkirim"), "no status on the letter");

        // per-document signer overrides the company default
        Quotation custom = quotationService.newDraftWithDefaults(client.getId());
        custom.setSignerName("Siti Rahma");
        custom.setSignerTitle("Manajer Penjualan");
        custom = quotationService.create(custom, List.of(line("Jasa instalasi", "1", "500000", null)));
        navigateTo("/quotations/" + custom.getQuotationNumber() + "/print");
        waitForPageLoad();
        assertThat(page.locator(".signature-box .name")).hasText("Siti Rahma");
        assertThat(page.locator(".signature-box .title")).hasText("Manajer Penjualan");
    }

    @Test
    @DisplayName("Draft can be edited and deleted; non-draft edit redirects with an error")
    void shouldEditAndDeleteDraft() {
        Quotation q = createQuotation("Ubah");
        navigateTo("/quotations/" + q.getQuotationNumber() + "/edit");
        page.fill("#subject", "Perihal baru");
        page.click("#btn-simpan");
        waitForPageLoad();
        assertThat(page.locator("[data-testid='quotation-detail']")).containsText("Perihal baru");

        page.click("#form-delete button");
        page.click("#n-confirm [data-confirm-ok]");
        waitForPageLoad();
        assertTrue(page.url().endsWith("/quotations"), page.url());
        assertTrue(quotationRepository.findByQuotationNumber(q.getQuotationNumber()).isEmpty());

        Quotation sent = quotationService.send(createQuotation("Kirim").getQuotationNumber());
        navigateTo("/quotations/" + sent.getQuotationNumber() + "/edit");
        assertEquals(baseUrl() + "/quotations/" + sent.getQuotationNumber(), page.url());
        assertThat(page.locator("[data-testid='flash-error']")).containsText("Draf");
    }

    @Test
    @DisplayName("List filters by status and client; client detail lists the quotation")
    void shouldListAndShowOnClientDetail() {
        Quotation draft = createQuotation("List A");
        Quotation sent = quotationService.send(createQuotation("List B").getQuotationNumber());

        navigateTo("/quotations?clientId=" + client.getId());
        waitForPageLoad();
        assertThat(page.locator("[data-testid='quotation-row']")).hasCount(2);
        navigateTo("/quotations?clientId=" + client.getId() + "&status=SENT");
        assertThat(page.locator("[data-testid='quotation-row']")).hasCount(1);
        assertThat(page.locator("[data-testid='quotation-row']")).containsText(sent.getQuotationNumber());

        navigateTo("/clients/" + client.getCode());
        assertThat(page.locator("[data-testid='quotations-section']")).containsText(draft.getQuotationNumber());
        page.click("#btn-new-quotation");
        waitForPageLoad();
        assertThat(page.locator("#clientLabel")).hasValue(client.getCode() + " - " + client.getName());
    }

    @Test
    @DisplayName("Screenshots for docs/quotation/screenshots")
    void shouldTakeScreenshots() {
        CompanyConfig config = companyConfigRepository.findFirst().orElseThrow();
        config.setCompanyName("PT Artivisi Intermedia");
        config.setCompanyAddress("Jl. Kemang Raya No. 12, Jakarta Selatan 12730");
        config.setCompanyPhone("021-7654321");
        config.setCompanyEmail("halo@artivisi.example");
        config.setTaxId("01.234.567.8-012.000");
        config.setSigningOfficerName("Budi Santoso");
        config.setSigningOfficerTitle("Direktur");
        companyConfigRepository.save(config);

        Quotation draft = createQuotation("Aplikasi kasir cabang");
        Quotation sent = quotationService.send(createQuotation("Pengembangan aplikasi akuntansi").getQuotationNumber());
        Quotation accepted = quotationService.accept(
                quotationService.send(createQuotation("Integrasi pembayaran").getQuotationNumber()).getQuotationNumber());
        Quotation rejected = quotationService.reject(
                quotationService.send(createQuotation("Pelatihan pengguna").getQuotationNumber()).getQuotationNumber(), "Anggaran belum tersedia");
        assertNotNull(draft);
        assertNotNull(rejected);

        page.setViewportSize(1280, 800);
        navigateTo("/quotations?clientId=" + client.getId());
        waitForPageLoad();
        shot("list", false);

        navigateTo("/quotations/new?client=" + client.getId());
        waitForPageLoad();
        page.fill("#subject", "Pengembangan aplikasi akuntansi");
        page.click("#btn-add-line");
        page.fill("#quo-lineDescription-0", "Analisis kebutuhan dan desain sistem");
        page.fill("#quo-lineQuantity-0", "2");
        page.fill("#quo-lineUnitPrice-0", "1000000");
        page.fill("#quo-lineTaxRate-0", "11");
        page.click("#btn-add-line");
        page.fill("#quo-lineDescription-1", "Pengembangan modul faktur dan laporan");
        page.fill("#quo-lineUnitPrice-1", "3000000");
        shot("form", true);

        page.setViewportSize(390, 844);
        shot("form-390", true);

        page.setViewportSize(1280, 800);
        navigateTo("/quotations/" + sent.getQuotationNumber());
        waitForPageLoad();
        shot("detail-sent", true);

        navigateTo("/quotations/" + accepted.getQuotationNumber());
        waitForPageLoad();
        shot("detail-accepted", true);

        page.setViewportSize(900, 1280);
        navigateTo("/quotations/" + sent.getQuotationNumber() + "/print");
        waitForPageLoad();
        shot("print", true);
    }

    // ---------- helpers ----------

    private void shot(String name, boolean fullPage) {
        SHOTS.toFile().mkdirs();
        page.screenshot(new Page.ScreenshotOptions().setPath(SHOTS.resolve(name + ".png")).setFullPage(fullPage));
    }

    private Quotation createQuotation(String subject) {
        Quotation q = quotationService.newDraftWithDefaults(client.getId());
        q.setSubject(subject);
        q.setNotes(INTERNAL_NOTE);
        q.setTerms("Harga belum termasuk PPN\nPembayaran 50% di muka\nGaransi 30 hari");
        QuotationLine l1 = line("Analisis kebutuhan dan desain sistem", "2", "1000000", "11");
        QuotationLine l2 = line("Pengembangan modul faktur dan laporan", "1", "3000000", null);
        return quotationService.create(q, List.of(l1, l2));
    }

    private static QuotationLine line(String description, String qty, String price, String tax) {
        QuotationLine l = new QuotationLine();
        l.setDescription(description);
        l.setQuantity(new BigDecimal(qty));
        l.setUnitPrice(new BigDecimal(price));
        l.setTaxRate(tax == null ? null : new BigDecimal(tax));
        return l;
    }

    private Client createClient() {
        String id = UUID.randomUUID().toString().substring(0, 8);
        Client c = new Client();
        c.setCode("QUO-CT-" + id);
        c.setName("PT Klien Penawaran " + id);
        c.setAddress("Jl. Sudirman No. 1, Jakarta");
        return clientService.create(c);
    }
}
