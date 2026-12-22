package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** The money logic of Numa through the real endpoints. Ledger figures are read with SQL. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class NumaMoneyFlowTest {

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();
    private final HttpClient client = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
    private final String today = LocalDate.now().toString();

    private String csrfHeader;
    private String csrfToken;
    private UUID cash;
    private UUID bank;
    private UUID revenue;
    private UUID expense;
    private UUID receivable;
    private UUID payable;
    private UUID pph23;
    private UUID clientId;
    private UUID vendorId;

    @BeforeEach
    void signIn() throws Exception {
        if (csrfToken != null) {
            return;
        }
        readCsrf();
        HttpResponse<String> login = send("POST", "/login", "application/x-www-form-urlencoded",
                "username=admin&password=admin", null);
        assertThat(login.statusCode()).isEqualTo(302);
        readCsrf();

        jdbc.update("UPDATE chart_of_accounts SET is_cash_bank = TRUE, cash_bank_source = 'EXPLICIT' "
                + "WHERE account_code IN ('1.1.01', '1.1.02')");
        cash = id("SELECT id FROM chart_of_accounts WHERE account_code = '1.1.01'");
        bank = id("SELECT id FROM chart_of_accounts WHERE account_code = '1.1.02'");
        revenue = id("SELECT id FROM chart_of_accounts WHERE account_type = 'REVENUE' AND NOT is_header AND active "
                + "AND deleted_at IS NULL ORDER BY account_code LIMIT 1");
        expense = id("SELECT id FROM chart_of_accounts WHERE account_type = 'EXPENSE' AND NOT is_header AND active "
                + "AND deleted_at IS NULL ORDER BY account_code LIMIT 1");
        receivable = id("SELECT id_receivable_account FROM company_config LIMIT 1");
        payable = id("SELECT id_payable_account FROM company_config LIMIT 1");
        pph23 = id("SELECT id FROM chart_of_accounts WHERE account_name = 'Kredit Pajak PPh 23'");
        clientId = UUID.randomUUID();
        jdbc.update("INSERT INTO clients (id, code, name) VALUES (?, 'NUMA-C', 'Numa Test Client')", clientId);
        vendorId = UUID.randomUUID();
        jdbc.update("INSERT INTO vendors (id, code, name) VALUES (?, 'NUMA-V', 'Numa Test Vendor')", vendorId);
    }

    @AfterAll
    void restoreFlags() {
        jdbc.update("UPDATE chart_of_accounts SET is_cash_bank = FALSE, cash_bank_source = NULL "
                + "WHERE account_code IN ('1.1.01', '1.1.02')");
    }

    @Test
    void invoiceSendPaymentDeleteAndCancel() throws Exception {
        BigDecimal receivableBefore = balance(receivable);
        BigDecimal bankBefore = balance(bank);
        BigDecimal pphBefore = balance(pph23);

        String invoice = ok("POST", "/api/numa/sales/invoices", """
                {"clientId":"%s","date":"%s","dueDate":"%s",
                 "lines":[{"description":"Consulting","quantity":2,"unitPrice":500000,"incomeAccountId":"%s"}]}
                """.formatted(clientId, today, today, revenue)).get("id").asString();
        String path = "/api/numa/sales/invoices/" + invoice;
        JsonNode sent = ok("POST", path + "/send", null);
        assertThat(sent.get("stage").asString()).isEqualTo("INVOICE_SENT");
        assertThat(sent.get("entries").get(0).get("status").asString()).isEqualTo("POSTED");
        assertThat(balance(receivable).subtract(receivableBefore)).isEqualByComparingTo("1000000");

        assertThat(call("POST", path + "/payments", payment(1_000_001, "0"), "over").statusCode()).isEqualTo(400);

        String body = payment(400_000, "20000");
        JsonNode paid = json.readTree(call("POST", path + "/payments", body, "pay-1").body());
        JsonNode again = json.readTree(call("POST", path + "/payments", body, "pay-1").body());
        assertThat(again.get("payments")).hasSize(1);
        assertThat(paid.get("stage").asString()).isEqualTo("PARTLY_PAID");
        assertThat(paid.get("balance").decimalValue()).isEqualByComparingTo("600000");
        assertThat(balance(bank).subtract(bankBefore)).isEqualByComparingTo("380000");
        assertThat(balance(pph23).subtract(pphBefore)).isEqualByComparingTo("20000");
        assertThat(balance(receivable).subtract(receivableBefore)).isEqualByComparingTo("600000");

        JsonNode open = ok("GET", "/api/numa/receivables", null);
        assertThat(open.get("total").decimalValue()).isEqualByComparingTo(jdbc.queryForObject("""
                SELECT SUM(i.amount + i.tax_amount - COALESCE((SELECT SUM(amount) FROM invoice_payments p
                    WHERE p.id_invoice = i.id), 0))
                FROM invoices i WHERE i.status IN ('SENT', 'PARTIAL', 'OVERDUE') AND i.invoice_date <= CURRENT_DATE""",
                BigDecimal.class));

        assertThat(call("POST", path + "/cancel", null, null).statusCode()).isEqualTo(409);
        String entry = paid.get("payments").get(0).get("transactionId").asString();
        assertThat(call("POST", "/api/transactions/" + entry + "/void",
                "{\"reason\":\"OTHER\",\"notes\":\"x\"}", null).statusCode()).isEqualTo(409);

        JsonNode unpaid = ok("DELETE", path + "/payments/" + paid.get("payments").get(0).get("id").asString(), null);
        assertThat(unpaid.get("stage").asString()).isEqualTo("INVOICE_SENT");
        assertThat(status(entry)).isEqualTo("VOID");
        assertThat(balance(bank)).isEqualByComparingTo(bankBefore);

        JsonNode cancelled = ok("POST", path + "/cancel", null);
        assertThat(cancelled.get("stage").asString()).isEqualTo("CANCELLED");
        assertThat(cancelled.get("entries")).allSatisfy(e -> assertThat(e.get("status").asString()).isEqualTo("VOID"));
        assertThat(balance(receivable)).isEqualByComparingTo(receivableBefore);
    }

    @Test
    void quoteKeepsItsIncomeAccountIntoTheInvoice() throws Exception {
        String quote = ok("POST", "/api/numa/sales/quotes", """
                {"clientId":"%s","date":"%s","title":"Work",
                 "lines":[{"description":"Work","quantity":1,"unitPrice":1000,"incomeAccountId":"%s"}]}
                """.formatted(clientId, today, revenue)).get("id").asString();
        ok("POST", "/api/numa/sales/quotes/" + quote + "/send", null);
        JsonNode invoice = ok("POST", "/api/numa/sales/quotes/" + quote + "/convert", null);
        assertThat(invoice.get("lines").get(0).get("incomeAccountId").asString()).isEqualTo(revenue.toString());
        assertThat(invoice.get("linkedQuoteNumber").asString()).startsWith("QUO-");
    }

    @Test
    void billApprovePayAndDeletePayment() throws Exception {
        BigDecimal payableBefore = balance(payable);
        BigDecimal cashBefore = balance(cash);
        String bill = ok("POST", "/api/numa/bills", """
                {"vendorId":"%s","date":"%s","dueDate":"%s",
                 "lines":[{"description":"Paper","quantity":1,"unitPrice":250000,"expenseAccountId":"%s"}]}
                """.formatted(vendorId, today, today, expense)).get("id").asString();
        String path = "/api/numa/bills/" + bill;
        ok("POST", path + "/approve", null);
        assertThat(balance(payable).subtract(payableBefore)).isEqualByComparingTo("-250000");

        JsonNode paid = ok("POST", path + "/payments",
                "{\"date\":\"%s\",\"amount\":250000,\"accountId\":\"%s\",\"method\":\"CASH\"}".formatted(today, cash));
        assertThat(paid.get("stage").asString()).isEqualTo("PAID");
        assertThat(balance(payable)).isEqualByComparingTo(payableBefore);
        assertThat(balance(cash).subtract(cashBefore)).isEqualByComparingTo("-250000");

        JsonNode unpaid = ok("DELETE", path + "/payments/" + paid.get("payments").get(0).get("id").asString(), null);
        assertThat(unpaid.get("stage").asString()).isEqualTo("TO_PAY");
        assertThat(balance(cash)).isEqualByComparingTo(cashBefore);

        // "Already in the books" records the payment and books nothing.
        ok("POST", path + "/payments",
                "{\"date\":\"%s\",\"amount\":1,\"alreadyInBooks\":true,\"method\":\"CASH\"}".formatted(today));
        assertThat(balance(cash)).isEqualByComparingTo(cashBefore);
    }

    @Test
    void moneyInOutTransferAndSignedProfit() throws Exception {
        BigDecimal cashBefore = balance(cash);
        BigDecimal bankBefore = balance(bank);
        JsonNode before = currentMonth();

        String in = money("IN", cash, "\"categoryId\":\"" + revenue + "\"", 500_000);
        JsonNode first = json.readTree(call("POST", "/api/numa/money", in, "money-1").body());
        JsonNode replay = json.readTree(call("POST", "/api/numa/money", in, "money-1").body());
        assertThat(replay.get("id")).isEqualTo(first.get("id"));
        assertThat(first.get("status").asString()).isEqualTo("POSTED");
        assertThat(first.get("direction").asString()).isEqualTo("IN");

        ok("POST", "/api/numa/money", money("OUT", cash, "\"categoryId\":\"" + expense + "\"", 100_000));
        JsonNode transfer = ok("POST", "/api/numa/money", money("TRANSFER", cash, "\"toAccountId\":\"" + bank + "\"", 50_000));
        assertThat(transfer.get("direction").asString()).isEqualTo("TRANSFER");
        // A refund out of an income category lowers income: sums are signed (L1).
        ok("POST", "/api/numa/money", money("OUT", cash, "\"categoryId\":\"" + revenue + "\"", 20_000));

        assertThat(balance(cash).subtract(cashBefore)).isEqualByComparingTo("330000");
        assertThat(balance(bank).subtract(bankBefore)).isEqualByComparingTo("50000");

        JsonNode after = currentMonth();
        assertThat(delta(before, after, "moneyIn")).isEqualByComparingTo("500000");
        assertThat(delta(before, after, "moneyOut")).isEqualByComparingTo("120000");
        assertThat(delta(before, after, "income")).isEqualByComparingTo("480000");
        assertThat(delta(before, after, "profit")).isEqualByComparingTo("380000");

        JsonNode overview = ok("GET", "/api/numa/accounts/" + cash + "/overview", null);
        assertThat(overview.get("closing").decimalValue()).isEqualByComparingTo(balance(cash));
        JsonNode entries = ok("GET", "/api/numa/accounts/" + cash + "/entries", null);
        assertThat(entries.get("items").get(0).get("runningBalance").decimalValue()).isEqualByComparingTo(balance(cash));
        for (String url : List.of("/api/numa/accounts", "/api/numa/transactions?direction=IN&q=Numa",
                "/api/numa/transactions/" + first.get("id").asString(), "/api/numa/payables",
                "/api/numa/sales?group=OVERDUE", "/api/numa/bills", "/api/numa/clients/" + clientId + "/overview",
                "/api/numa/vendors/" + vendorId + "/overview")) {
            ok("GET", url, null);
        }
    }

    // ---------- helpers ----------

    private JsonNode currentMonth() throws Exception {
        JsonNode months = ok("GET", "/api/numa/home", null).get("months");
        return months.get(months.size() - 1);
    }

    private static BigDecimal delta(JsonNode before, JsonNode after, String field) {
        return after.get(field).decimalValue().subtract(before.get(field).decimalValue());
    }

    private String money(String kind, UUID account, String other, int amount) {
        return "{\"kind\":\"%s\",\"date\":\"%s\",\"amount\":%d,\"accountId\":\"%s\",%s,\"description\":\"Numa %s\"}"
                .formatted(kind, today, amount, account, other, kind);
    }

    private String payment(int amount, String withheld) {
        return "{\"date\":\"%s\",\"amount\":%d,\"accountId\":\"%s\",\"method\":\"TRANSFER\",\"pph23Withheld\":%s}"
                .formatted(today, amount, bank, withheld);
    }

    private UUID id(String sql) {
        return jdbc.queryForObject(sql, UUID.class);
    }

    private BigDecimal balance(UUID account) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(je.debit_amount - je.credit_amount), 0) FROM journal_entries je
                JOIN transactions t ON t.id = je.id_transaction
                WHERE t.status = 'POSTED' AND je.deleted_at IS NULL AND je.id_account = ?""", BigDecimal.class, account);
    }

    private String status(String transactionId) {
        return jdbc.queryForObject("SELECT status FROM transactions WHERE id = ?", String.class,
                UUID.fromString(transactionId));
    }

    private void readCsrf() throws Exception {
        JsonNode csrf = json.readTree(send("GET", "/api/numa/session", null, null, null).body()).get("csrf");
        csrfHeader = csrf.get("headerName").asString();
        csrfToken = csrf.get("token").asString();
    }

    private JsonNode ok(String method, String path, String body) throws Exception {
        HttpResponse<String> response = call(method, path, body, null);
        assertThat(response.statusCode()).as(method + " " + path + " " + response.body()).isBetween(200, 201);
        return json.readTree(response.body());
    }

    private HttpResponse<String> call(String method, String path, String body, String key) throws Exception {
        return send(method, path, "application/json", body, key);
    }

    private HttpResponse<String> send(String method, String path, String type, String body, String key) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("X-Forwarded-For", "10.2.0.1")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        if (type != null) {
            request.header("Content-Type", type);
        }
        if (csrfToken != null) {
            request.header(csrfHeader, csrfToken);
        }
        if (key != null) {
            request.header("Idempotency-Key", key);
        }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }
}
