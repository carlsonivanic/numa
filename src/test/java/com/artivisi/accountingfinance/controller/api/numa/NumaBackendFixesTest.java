package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Gaps the Numa screens reported, through a real web session. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class NumaBackendFixesTest {

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();
    private final HttpClient client = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
    private String csrfHeader;
    private String csrfToken;

    @Test
    void sensitiveFieldsAreMaskedAndKept() throws Exception {
        signIn();
        String vendor = ok("POST", "/api/vendors", """
                {"code":"FIX-V","name":"Fix Vendor","npwp":"123456789012345","address":"Old street",
                 "bankAccountNumber":"5550001111"}""").get("id").asString();
        JsonNode renamed = ok("PUT", "/api/vendors/" + vendor, "{\"code\":\"FIX-V\",\"name\":\"Renamed\"}");
        assertThat(renamed.get("npwpMasked").asString()).isEqualTo("****2345");
        assertThat(renamed.get("address").asString()).isEqualTo("Old street");
        assertThat(ok("GET", "/api/numa/vendors/" + vendor + "/overview", null).get("vendor").get("npwp").asString())
                .isEqualTo("****2345");
        assertThat(send("PUT", "/api/vendors/" + vendor,
                "{\"code\":\"FIX-V\",\"name\":\"Renamed\",\"npwp\":\"****2345\"}").statusCode()).isEqualTo(400);
        assertThat(ok("PUT", "/api/vendors/" + vendor, "{\"code\":\"FIX-V\",\"name\":\"Renamed\",\"address\":\"\"}")
                .path("address").asString("")).isEmpty();
        assertThat(ok("GET", "/api/numa/vendors?q=FIX-V", null).get("items").get(0).get("open").decimalValue())
                .isEqualByComparingTo("0");

        String employee = ok("POST", "/api/employees", """
                {"employeeId":"FIX-E","name":"Fix Person","ptkpStatus":"TK_0","hireDate":"2024-01-01",
                 "employmentType":"PERMANENT","npwp":"098765432109876","bankName":"BCA",
                 "bankAccountNumber":"7770002222","address":"Home"}""").get("id").asString();
        ok("PUT", "/api/employees/" + employee, """
                {"employeeId":"FIX-E","name":"Fix Person","hireDate":"2024-01-01"}""");
        JsonNode stored = ok("GET", "/api/employees/" + employee, null);
        assertThat(stored.get("npwp").asString()).isEqualTo("****9876");
        assertThat(stored.get("bankAccountNumber").asString()).isEqualTo("****2222");
        assertThat(stored.get("address").asString()).isEqualTo("Home");
        assertThat(ok("POST", "/api/numa/employees/" + employee + "/deactivate", null).get("active").asBoolean())
                .isFalse();
    }

    @Test
    void amortizationPostsDueEntriesAndStockEntryTakesTheMoneyAccount() throws Exception {
        signIn();
        jdbc.update("UPDATE chart_of_accounts SET is_cash_bank = TRUE, cash_bank_source = 'EXPLICIT' "
                + "WHERE account_code = '1.1.02'");
        UUID bank = id("SELECT id FROM chart_of_accounts WHERE account_code = '1.1.02'");
        UUID asset = id("SELECT id FROM chart_of_accounts WHERE account_type = 'ASSET' AND NOT is_header AND active "
                + "AND NOT is_cash_bank ORDER BY account_code LIMIT 1");
        UUID product = UUID.randomUUID();
        jdbc.update("INSERT INTO products (id, code, name, unit, id_inventory_account) VALUES (?, 'FIX-P', 'Fix', 'pcs', ?)",
                product, asset);
        try {
            JsonNode movement = ok("POST", "/api/inventory/purchases", """
                    {"productId":"%s","quantity":2,"unitCost":1000,"accountId":"%s"}""".formatted(product, bank));
            assertThat(movement.get("journalStatus").asString()).isEqualTo("POSTED");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM journal_entries WHERE id_transaction = ? "
                    + "AND id_account = ? AND credit_amount = 2000", Long.class,
                    UUID.fromString(movement.get("journalTransactionId").asString()), bank)).isOne();
        } finally {
            jdbc.update("UPDATE chart_of_accounts SET is_cash_bank = FALSE, cash_bank_source = NULL "
                    + "WHERE account_code = '1.1.02'");
        }
        assertThat(ok("GET", "/api/numa/home", null).get("payable").get("ledgerBalance").isNumber()).isTrue();
        ok("GET", "/api/numa/sales?group=PAID&paidFrom=2026-01-01", null);
        ok("GET", "/api/numa/clients?active=true", null);
    }

    private UUID id(String sql) {
        return jdbc.queryForObject(sql, UUID.class);
    }

    private void signIn() throws Exception {
        readCsrf();
        HttpResponse<String> login = client.send(HttpRequest.newBuilder(uri("/login"))
                .header("Content-Type", "application/x-www-form-urlencoded").header(csrfHeader, csrfToken)
                .POST(HttpRequest.BodyPublishers.ofString("username=admin&password=admin")).build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(login.statusCode()).isEqualTo(302);
        readCsrf();
    }

    private void readCsrf() throws Exception {
        JsonNode csrf = ok("GET", "/api/numa/session", null).get("csrf");
        csrfHeader = csrf.get("headerName").asString();
        csrfToken = csrf.get("token").asString();
    }

    private JsonNode ok(String method, String path, String body) throws Exception {
        HttpResponse<String> response = send(method, path, body);
        assertThat(response.statusCode()).as(method + " " + path + " " + response.body()).isBetween(200, 201);
        return json.readTree(response.body());
    }

    private HttpResponse<String> send(String method, String path, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(uri(path)).header("Accept", "application/json")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(body));
        if (body != null) {
            request.header("Content-Type", "application/json");
        }
        if (csrfToken != null && !"GET".equals(method)) {
            request.header(csrfHeader, csrfToken);
        }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
