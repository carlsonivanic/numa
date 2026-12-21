package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.functional.service.ServiceTestDataInitializer;
import com.artivisi.accountingfinance.repository.UserRepository;
import com.artivisi.accountingfinance.service.DeviceAuthService;
import com.artivisi.accountingfinance.ui.PlaywrightTestBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.microsoft.playwright.APIRequest;
import com.microsoft.playwright.APIRequestContext;
import com.microsoft.playwright.APIResponse;
import com.microsoft.playwright.options.RequestOptions;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

@DisplayName("Quotation API - Functional Tests")
@Import(ServiceTestDataInitializer.class)
class QuotationApiTest extends PlaywrightTestBase {

    private static final int YEAR = 2213;

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private UserRepository userRepository;
    @Autowired private DeviceAuthService deviceAuthService;

    private APIRequestContext apiContext;
    private ObjectMapper objectMapper;
    private String accessToken;

    @BeforeEach
    void setUp() throws Exception {
        objectMapper = new ObjectMapper();
        objectMapper.findAndRegisterModules();
        apiContext = playwright.request().newContext(new APIRequest.NewContextOptions().setBaseURL(baseUrl()));
        accessToken = authenticateViaDeviceFlow();
    }

    @AfterEach
    void tearDown() {
        if (apiContext != null) {
            apiContext.dispose();
        }
    }

    @Test
    @DisplayName("Quotation lifecycle: create -> update -> send -> convert (invoice DRAFT, same lines) -> second convert 409 -> duplicate")
    void testLifecycle() throws Exception {
        String clientCode = createClient();
        APIResponse response = post("/api/quotations", request(clientCode, List.of(
                Map.of("description", "Konsultasi", "quantity", 2, "unitPrice", 1000000, "taxRate", 11),
                Map.of("description", "Setup", "unitPrice", 500000))));
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        JsonNode created = parse(response);
        String number = created.get("quotationNumber").asText();
        assertThat(number).matches("QUO-\\d{6}-\\d{4}");
        assertThat(created.get("status").asText()).isEqualTo("DRAFT");
        assertThat(created.get("lines")).hasSize(2);
        assertThat(created.get("amount").decimalValue()).isEqualByComparingTo("2500000");
        assertThat(created.get("totalAmount").decimalValue()).isEqualByComparingTo("2720000");
        assertThat(created.get("validUntil").asText()).isNotBlank();
        assertThat(created.get("invoiceNumber").isNull()).isTrue();

        JsonNode fetched = parse(get("/api/quotations/" + number));
        assertThat(fetched.get("clientCode").asText()).isEqualTo(clientCode);
        assertThat(fetched.get("terms").asText()).isEqualTo("Bayar 14 hari");

        Map<String, Object> update = request(clientCode, List.of(Map.of("description", "Paket", "unitPrice", 3000000)));
        update.put("subject", "Revisi");
        response = send(accessToken, "PUT", "/api/quotations/" + number, update);
        assertThat(response.status()).as(response.text()).isEqualTo(200);
        JsonNode updated = parse(response);
        assertThat(updated.get("quotationNumber").asText()).isEqualTo(number);
        assertThat(updated.get("subject").asText()).isEqualTo("Revisi");
        assertThat(updated.get("lines")).hasSize(1);

        response = post("/api/quotations/" + number + "/send", null);
        assertThat(response.status()).as(response.text()).isEqualTo(200);
        assertThat(parse(response).get("status").asText()).isEqualTo("SENT");
        // SENT is no longer editable.
        assertApiError(send(accessToken, "PUT", "/api/quotations/" + number, update), 409, "CONFLICT");

        response = post("/api/quotations/" + number + "/convert", null);
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        String invoiceNumber = parse(response).get("invoiceNumber").asText();
        assertThat(invoiceNumber).startsWith("INV-");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status || '|' || (SELECT COUNT(*) FROM invoice_lines l WHERE l.id_invoice = i.id) FROM invoices i WHERE invoice_number = ?",
                String.class, invoiceNumber)).isEqualTo("DRAFT|1");
        JsonNode after = parse(get("/api/quotations/" + number));
        assertThat(after.get("status").asText()).isEqualTo("ACCEPTED");
        assertThat(after.get("invoiceNumber").asText()).isEqualTo(invoiceNumber);

        assertApiError(post("/api/quotations/" + number + "/convert", null), 409, "CONFLICT");
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices WHERE notes LIKE ?", Integer.class,
                "%" + number + "%")).isEqualTo(1);

        response = post("/api/quotations/" + number + "/duplicate", null);
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        JsonNode copy = parse(response);
        assertThat(copy.get("status").asText()).isEqualTo("DRAFT");
        assertThat(copy.get("quotationNumber").asText()).isNotEqualTo(number);
        assertThat(copy.get("lines")).hasSize(1);

        JsonNode list = parse(get("/api/quotations?status=accepted&clientId=" + after.get("clientId").asText()));
        assertThat(list.get("totalElements").asInt()).isEqualTo(1);
    }

    @Test
    @DisplayName("Reject keeps the reason; delete only DRAFT; unknown number 404; reject from DRAFT 409")
    void testRejectDeleteAndErrors() throws Exception {
        String clientCode = createClient();
        List<Map<String, Object>> lines = List.of(Map.of("description", "Jasa", "unitPrice", 1000));
        String number = parse(post("/api/quotations", request(clientCode, lines))).get("quotationNumber").asText();

        assertApiError(post("/api/quotations/" + number + "/reject", Map.of("reason", "x")), 409, "CONFLICT");
        assertApiError(post("/api/quotations/" + number + "/convert", null), 409, "CONFLICT");
        post("/api/quotations/" + number + "/send", null);
        APIResponse response = post("/api/quotations/" + number + "/reject", Map.of("reason", "Terlalu mahal"));
        assertThat(response.status()).as(response.text()).isEqualTo(200);
        JsonNode rejected = parse(response);
        assertThat(rejected.get("status").asText()).isEqualTo("REJECTED");
        assertThat(rejected.get("rejectionReason").asText()).isEqualTo("Terlalu mahal");
        assertApiError(send(accessToken, "DELETE", "/api/quotations/" + number, null), 409, "CONFLICT");

        String draft = parse(post("/api/quotations", request(clientCode, lines))).get("quotationNumber").asText();
        assertThat(send(accessToken, "DELETE", "/api/quotations/" + draft, null).status()).isEqualTo(204);
        assertApiError(get("/api/quotations/" + draft), 404, "NOT_FOUND");
        assertApiError(post("/api/quotations/QUO-NOPE/send", null), 404, "NOT_FOUND");

        // Empty quotation cannot be sent.
        Map<String, Object> empty = request(clientCode, List.of());
        String emptyNumber = parse(post("/api/quotations", empty)).get("quotationNumber").asText();
        assertApiError(post("/api/quotations/" + emptyNumber + "/send", null), 409, "CONFLICT");
    }

    @Test
    @DisplayName("Validation: missing client 400, missing date 400, unknown client/product 404, validUntil before date 400")
    void testValidation() throws Exception {
        String clientCode = createClient();
        List<Map<String, Object>> lines = List.of(Map.of("description", "Jasa", "unitPrice", 1000));
        long before = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM quotations", Long.class);

        Map<String, Object> noClient = request(clientCode, lines);
        noClient.remove("clientCode");
        assertApiError(post("/api/quotations", noClient), 400, "INVALID_REQUEST");
        Map<String, Object> unknownClient = request("NOPE-" + shortId(), lines);
        assertApiError(post("/api/quotations", unknownClient), 404, "NOT_FOUND");
        APIResponse response = post("/api/quotations", Map.of("clientCode", clientCode));
        assertApiError(response, 400, "VALIDATION_ERROR");
        assertThat(parse(response).get("fieldErrors").get("quotationDate").asText()).isEqualTo("Tanggal penawaran wajib diisi");
        Map<String, Object> backwards = request(clientCode, lines);
        backwards.put("validUntil", (YEAR - 1) + "-01-01");
        assertApiError(post("/api/quotations", backwards), 400, "INVALID_REQUEST");
        assertApiError(post("/api/quotations", request(clientCode, List.of(
                Map.of("description", "X", "unitPrice", 1, "productCode", "NO-SUCH-PRODUCT")))), 404, "NOT_FOUND");
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM quotations", Long.class)).isEqualTo(before);
    }

    @Test
    @DisplayName("Scopes: invoices:read cannot write, clients:write cannot read quotations")
    void testScopes() throws Exception {
        String clientCode = createClient();
        Map<String, Object> request = request(clientCode, List.of(Map.of("description", "Jasa", "unitPrice", 1000)));
        long before = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM quotations", Long.class);

        String readOnly = serviceToken("invoices:read");
        assertThat(send(readOnly, "POST", "/api/quotations", request).status()).isEqualTo(403);
        assertThat(send(readOnly, "POST", "/api/quotations/QUO-X/send", null).status()).isEqualTo(403);
        assertThat(apiContext.get("/api/quotations", RequestOptions.create().setHeader("Authorization", "Bearer " + readOnly)).status())
                .isEqualTo(200);
        String other = serviceToken("clients:write");
        assertThat(apiContext.get("/api/quotations", RequestOptions.create().setHeader("Authorization", "Bearer " + other)).status())
                .isEqualTo(403);
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM quotations", Long.class)).isEqualTo(before);
    }

    // --- Helpers ---

    private Map<String, Object> request(String clientCode, List<Map<String, Object>> lines) {
        Map<String, Object> request = new HashMap<>();
        request.put("clientCode", clientCode);
        request.put("quotationDate", YEAR + "-03-01");
        request.put("validUntil", YEAR + "-03-31");
        request.put("terms", "Bayar 14 hari");
        if (!lines.isEmpty()) {
            request.put("lines", lines);
        }
        return request;
    }

    private String createClient() throws Exception {
        String code = "CL-" + shortId();
        APIResponse response = post("/api/clients", Map.of("code", code, "name", "PT Pelanggan " + code));
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        return code;
    }

    private static String shortId() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    }

    private APIResponse get(String path) {
        return apiContext.get(path, RequestOptions.create().setHeader("Authorization", "Bearer " + accessToken));
    }

    private APIResponse post(String path, Object data) {
        return send(accessToken, "POST", path, data);
    }

    private APIResponse send(String token, String method, String path, Object data) {
        RequestOptions options = RequestOptions.create()
                .setHeader("Authorization", "Bearer " + token)
                .setHeader("Content-Type", "application/json");
        if (data != null) {
            options.setData(data);
        }
        return switch (method) {
            case "PUT" -> apiContext.put(path, options);
            case "DELETE" -> apiContext.delete(path, options);
            default -> apiContext.post(path, options);
        };
    }

    private void assertApiError(APIResponse response, int status, String code) throws Exception {
        assertThat(response.status()).as(response.text()).isEqualTo(status);
        assertThat(parse(response).get("error").asText()).as(response.text()).isEqualTo(code);
    }

    private JsonNode parse(APIResponse response) throws Exception {
        return objectMapper.readTree(response.text());
    }

    private String serviceToken(String scopes) {
        User admin = userRepository.findByUsername("admin").orElseThrow();
        return deviceAuthService.createServiceToken(admin, "quoapi-" + shortId(), "quoapi", scopes, 60).getTokenHash();
    }

    private String authenticateViaDeviceFlow() throws Exception {
        Map<String, String> codeRequest = new HashMap<>();
        codeRequest.put("clientId", "quotation-api-test");

        APIResponse codeResponse = apiContext.post("/api/device/code",
                RequestOptions.create()
                        .setHeader("Content-Type", "application/json")
                        .setData(codeRequest));

        assertThat(codeResponse.ok()).isTrue();

        JsonNode codeData = objectMapper.readTree(codeResponse.text());
        String deviceCode = codeData.get("deviceCode").asText();
        String userCode = codeData.get("userCode").asText();

        loginAsAdmin();
        navigateTo("/device?code=" + userCode);
        waitForPageLoad();

        page.locator("input[name='deviceName']").fill("Quotation API Test Device");
        page.locator("button[type='submit']:has-text('Otorisasi Perangkat')").click();
        waitForPageLoad();

        Map<String, String> tokenRequest = new HashMap<>();
        tokenRequest.put("deviceCode", deviceCode);

        AtomicReference<String> tokenRef = new AtomicReference<>();
        await().atMost(Duration.ofSeconds(20)).pollInterval(Duration.ofSeconds(2)).until(() -> {
            APIResponse tokenResponse = apiContext.post("/api/device/token",
                    RequestOptions.create()
                            .setHeader("Content-Type", "application/json")
                            .setData(tokenRequest));
            if (tokenResponse.ok()) {
                JsonNode tokenData = objectMapper.readTree(tokenResponse.text());
                tokenRef.set(tokenData.get("accessToken").asText());
                return true;
            }
            return false;
        });

        return tokenRef.get();
    }
}
