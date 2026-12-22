package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Part B through the real endpoints: permissions, reports, search and every read endpoint. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class NumaPartBTest {

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private PasswordEncoder encoder;

    private final JsonMapper json = JsonMapper.builder().build();
    private final String today = LocalDate.now().toString();
    private Session admin;
    private Session staff;

    private record Session(HttpClient client, String header, String token) {}

    @BeforeAll
    void signIn() throws Exception {
        UUID staffId = UUID.randomUUID();
        jdbc.update("INSERT INTO users (id, username, password, full_name, active) VALUES (?, 'numa-staff', ?, "
                + "'Numa Staff', TRUE)", staffId, encoder.encode("Staff#Pass123"));
        jdbc.update("INSERT INTO user_roles (id, id_user, role, created_by) VALUES (?, ?, 'STAFF', 'test')",
                UUID.randomUUID(), staffId);
        admin = signIn("admin", "admin");
        staff = signIn("numa-staff", "Staff%23Pass123");
    }

    @Test
    void projectsAndRecurringCheckPermissions() throws Exception {
        String body = "{\"code\":\"NUMA-P1\",\"name\":\"Numa project\",\"contractValue\":1000}";
        assertThat(call(staff, "GET", "/api/numa/projects", null).statusCode()).isEqualTo(200);
        assertThat(call(staff, "POST", "/api/numa/projects", body).statusCode()).isEqualTo(403);
        assertThat(call(staff, "GET", "/api/numa/recurring", null).statusCode()).isEqualTo(200);
        assertThat(call(staff, "DELETE", "/api/numa/recurring/" + UUID.randomUUID(), null).statusCode()).isEqualTo(403);
        assertThat(call(staff, "GET", "/api/numa/users", null).statusCode()).isEqualTo(403);
        assertThat(call(staff, "PUT", "/api/numa/settings/company",
                "{\"companyName\":\"x\",\"fiscalYearStartMonth\":1,\"quotationValidityDays\":1}").statusCode())
                .isEqualTo(403);

        String id = ok("POST", "/api/numa/projects", body).get("project").get("id").asString();
        String path = "/api/numa/projects/" + id;
        JsonNode detail = ok("POST", path + "/milestones", "{\"name\":\"Start\",\"weightPercent\":40}");
        String milestone = detail.get("milestones").get(0).get("id").asString();
        detail = ok("POST", path + "/payment-terms",
                "{\"name\":\"Down payment\",\"percentage\":30,\"dueTrigger\":\"ON_SIGNING\",\"milestoneId\":\"" + milestone + "\"}");
        assertThat(detail.get("paymentTerms").get(0).get("calculatedAmount").decimalValue()).isEqualByComparingTo("300");
        assertThat(ok("POST", path + "/archive", null).get("project").get("status").asString()).isEqualTo("ARCHIVED");
        assertThat(ok("GET", path + "/profitability?from=2030-01-01&to=2030-12-31", null).get("profit").asInt()).isZero();
    }

    @Test
    void userUpdateKeepsAndChangesRoles() throws Exception {
        String user = ok("POST", "/api/numa/users",
                "{\"username\":\"numa-u\",\"fullName\":\"U\",\"roles\":[\"STAFF\"],\"password\":\"Numa#Tmp12345\"}")
                .get("id").asString();
        String path = "/api/numa/users/" + user;
        ok("PUT", path, "{\"username\":\"numa-u\",\"fullName\":\"U2\",\"roles\":[\"STAFF\"]}");
        assertThat(ok("PUT", path, "{\"username\":\"numa-u\",\"fullName\":\"U2\",\"roles\":[\"STAFF\",\"AUDITOR\"]}")
                .get("roles")).hasSize(2);
    }

    @Test
    void reportsBalanceAndKeepSigns() throws Exception {
        String cash = id("1.1.01");
        jdbc.update("UPDATE chart_of_accounts SET is_cash_bank = TRUE, cash_bank_source = 'EXPLICIT' WHERE account_code = '1.1.01'");
        String revenue = jdbc.queryForObject("SELECT CAST(id AS text) FROM chart_of_accounts WHERE account_type = 'REVENUE' "
                + "AND NOT is_header AND active AND deleted_at IS NULL ORDER BY account_code LIMIT 1", String.class);
        String range = "from=" + today + "&to=" + today;
        double before = total(ok("GET", "/api/numa/reports/profit-loss?" + range, null), "profit");
        ok("POST", "/api/numa/money", "{\"kind\":\"IN\",\"date\":\"%s\",\"amount\":700000,\"accountId\":\"%s\",\"categoryId\":\"%s\",\"description\":\"Sale\"}"
                .formatted(today, cash, revenue));
        JsonNode pl = ok("GET", "/api/numa/reports/profit-loss?" + range + "&compare=PREVIOUS", null);
        assertThat(total(pl, "profit") - before).isEqualTo(700000);
        assertThat(pl.get("compare").get("to").asString()).isLessThan(today);

        JsonNode sheet = ok("GET", "/api/numa/reports/balance-sheet?asOf=" + today + "&compare=LAST_YEAR", null);
        assertThat(sheet.get("balanced").asBoolean()).isTrue();
        assertThat(total(sheet, "assets")).isEqualTo(total(sheet, "liabilitiesAndEquity"));
        assertThat(ok("GET", "/api/numa/reports/trial-balance?asOf=" + today, null).get("balanced").asBoolean()).isTrue();
        assertThat(ok("GET", "/api/numa/reports/cash-flow?" + range + "&compare=PREVIOUS", null).get("sections")).hasSize(3);
        assertThat(call(admin, "GET", pl.get("exports").get("pdf").asString(), null).statusCode()).isEqualTo(200);
    }

    @Test
    void searchReturnsRecordsOnlyForWhatTheUserMaySee() throws Exception {
        jdbc.update("INSERT INTO clients (id, code, name) VALUES (?, 'NUMA-S', 'Zebrafinch Numa')", UUID.randomUUID());
        JsonNode hits = ok("GET", "/api/numa/search?q=Zebrafinch", null);
        assertThat(hits).hasSize(1);
        assertThat(hits.get(0).get("type").asString()).isEqualTo("CLIENT");
        assertThat(hits.get(0).get("url").isNull()).isTrue();
    }

    @Test
    void nextNumberAndBillDocuments() throws Exception {
        assertThat(ok("GET", "/api/numa/sales/next-number", null).get("number").asString()).isNotBlank();
        assertThat(ok("GET", "/api/numa/sales/next-number?kind=QUOTE", null).get("number").asString()).isNotBlank();

        UUID vendor = UUID.randomUUID();
        jdbc.update("INSERT INTO vendors (id, code, name) VALUES (?, 'NUMA-BD', 'Numa Doc Vendor')", vendor);
        String expense = jdbc.queryForObject("SELECT CAST(id AS text) FROM chart_of_accounts WHERE account_type = 'EXPENSE' "
                + "AND NOT is_header AND active AND deleted_at IS NULL ORDER BY account_code LIMIT 1", String.class);
        String bill = ok("POST", "/api/numa/bills", """
                {"vendorId":"%s","date":"%s","dueDate":"%s",
                 "lines":[{"description":"Paper","quantity":1,"unitPrice":1,"expenseAccountId":"%s"}]}
                """.formatted(vendor, today, today, expense)).get("id").asString();
        String boundary = "numa";
        String multipart = "--numa\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.pdf\"\r\n"
                + "Content-Type: application/pdf\r\n\r\n%PDF-1.4\n%%EOF\r\n--numa--\r\n";
        HttpResponse<String> upload = send(admin, "POST", "/api/numa/bills/" + bill + "/documents",
                "multipart/form-data; boundary=" + boundary, multipart);
        assertThat(upload.statusCode()).as(upload.body()).isEqualTo(201);
        assertThat(ok("GET", "/api/numa/bills/" + bill + "/documents", null)).hasSize(1);
        assertThat(ok("GET", "/api/numa/bills/" + bill, null).get("documents")).hasSize(1);
    }

    @Test
    void everyReadEndpointAnswers() throws Exception {
        int year = LocalDate.now().getYear();
        for (String path : new String[] {
                "projects", "recurring", "settings/company", "settings/bank-accounts", "users", "users/roles",
                "insights/overview?from=" + year + "-01-01&to=" + today, "bank-matching", "taxes/overview?year=" + year,
                "periods?year=" + year, "alerts", "tags", "me/payslips?year=" + year}) {
            HttpResponse<String> response = call(admin, "GET", "/api/numa/" + path, null);
            // The admin user is not linked to an employee.
            assertThat(response.statusCode()).as(path + " " + response.body())
                    .isEqualTo(path.startsWith("me/") ? 404 : 200);
        }
    }

    private static double total(JsonNode report, String key) {
        for (JsonNode total : report.get("totals")) {
            if (total.get("key").asString().equals(key)) {
                return total.get("amount").asDouble();
            }
        }
        throw new AssertionError("no total " + key);
    }

    private String id(String code) {
        return jdbc.queryForObject("SELECT CAST(id AS text) FROM chart_of_accounts WHERE account_code = ?", String.class, code);
    }

    private Session signIn(String username, String password) throws Exception {
        HttpClient client = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
        Session anonymous = csrf(client);
        assertThat(send(anonymous, "POST", "/login", "application/x-www-form-urlencoded",
                "username=" + username + "&password=" + password).statusCode()).isEqualTo(302);
        return csrf(client);
    }

    private Session csrf(HttpClient client) throws Exception {
        HttpResponse<String> response = client.send(HttpRequest.newBuilder(uri("/api/numa/session")).build(),
                HttpResponse.BodyHandlers.ofString());
        JsonNode csrf = json.readTree(response.body()).get("csrf");
        return new Session(client, csrf.get("headerName").asString(), csrf.get("token").asString());
    }

    private JsonNode ok(String method, String path, String body) throws Exception {
        HttpResponse<String> response = call(admin, method, path, body);
        assertThat(response.statusCode()).as(method + " " + path + " " + response.body()).isBetween(200, 201);
        return json.readTree(response.body());
    }

    private HttpResponse<String> call(Session session, String method, String path, String body) throws Exception {
        return send(session, method, path, "application/json", body);
    }

    private HttpResponse<String> send(Session session, String method, String path, String type, String body)
            throws Exception {
        HttpRequest request = HttpRequest.newBuilder(uri(path))
                .header("Content-Type", type)
                .header(session.header(), session.token())
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(body))
                .build();
        return session.client().send(request, HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
