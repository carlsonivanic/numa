package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.entity.Product;
import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.functional.service.ServiceTestDataInitializer;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.repository.ProductRepository;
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

@DisplayName("Invoice API - Functional Tests")
@Import(ServiceTestDataInitializer.class)
class InvoiceApiTest extends PlaywrightTestBase {

    private static final int YEAR = 2210;

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private UserRepository userRepository;
    @Autowired private DeviceAuthService deviceAuthService;
    @Autowired private ProductRepository productRepository;
    @Autowired private ChartOfAccountRepository chartOfAccountRepository;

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
    @DisplayName("Invoice lifecycle: create (2 lines) -> send (DRAFT revenue txn) -> partial -> overpay rejected -> paid")
    void testInvoiceLifecycle() throws Exception {
        Product product = product();
        String clientCode = createClient();

        Map<String, Object> request = invoiceRequest(clientCode, YEAR + "-03-01", YEAR + "-03-31", List.of(
                Map.of("description", "Konsultasi", "quantity", 2, "unitPrice", 1000000, "taxRate", 11,
                        "productCode", product.getCode()),
                Map.of("description", "Setup", "unitPrice", 500000, "productId", product.getId().toString())));
        APIResponse response = post("/api/invoices", request);
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        JsonNode created = parse(response);
        String id = created.get("id").asText();
        assertThat(created.get("invoiceNumber").asText()).matches("INV-\\d{6}-\\d{4}");
        assertThat(created.get("clientCode").asText()).isEqualTo(clientCode);
        assertThat(created.get("status").asText()).isEqualTo("DRAFT");
        assertThat(created.get("amount").decimalValue()).isEqualByComparingTo("2500000");
        assertThat(created.get("taxAmount").decimalValue()).isEqualByComparingTo("220000");
        assertThat(created.get("totalAmount").decimalValue()).isEqualByComparingTo("2720000");
        assertThat(created.get("lines").size()).isEqualTo(2);
        assertThat(created.get("lines").get(0).get("amount").decimalValue()).isEqualByComparingTo("2000000");
        assertThat(created.get("lines").get(0).get("taxAmount").decimalValue()).isEqualByComparingTo("220000");
        assertThat(created.get("lines").get(0).get("productCode").asText()).isEqualTo(product.getCode());
        assertThat(created.get("lines").get(1).get("quantity").decimalValue()).isEqualByComparingTo("1");
        assertThat(sourceTransactions(id)).isEmpty();

        JsonNode sent = parse(post("/api/invoices/" + id + "/send", null));
        assertThat(sent.get("status").asText()).isEqualTo("SENT");
        assertThat(sent.get("sentAt").isNull()).isFalse();
        assertThat(sourceTransactions(id)).containsExactly("DRAFT|" + YEAR + "-03-01|2720000.00");
        assertApiError(post("/api/invoices/" + id + "/send", null), 409, "CONFLICT");
        assertThat(sourceTransactions(id)).hasSize(1);

        Map<String, Object> partial = Map.of("paymentDate", YEAR + "-03-10", "amount", 1000000,
                "paymentMethod", "TRANSFER", "referenceNumber", "TRX-1", "notes", "DP");
        response = post("/api/invoices/" + id + "/payments", partial);
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        JsonNode afterPartial = parse(response);
        assertThat(afterPartial.get("status").asText()).isEqualTo("PARTIAL");
        assertThat(afterPartial.get("paidAmount").decimalValue()).isEqualByComparingTo("1000000");
        assertThat(afterPartial.get("balanceDue").decimalValue()).isEqualByComparingTo("1720000");
        assertThat(afterPartial.get("payments").size()).isEqualTo(1);
        assertThat(afterPartial.get("payments").get(0).get("referenceNumber").asText()).isEqualTo("TRX-1");

        Map<String, Object> over = Map.of("paymentDate", YEAR + "-03-11", "amount", 2000000, "paymentMethod", "CASH");
        response = post("/api/invoices/" + id + "/payments", over);
        assertApiError(response, 400, "INVALID_REQUEST");
        assertThat(parse(response).get("message").asText()).contains("more than the invoice total");
        assertThat(parse(get("/api/invoices/" + id)).get("payments").size()).isEqualTo(1);

        Map<String, Object> rest = Map.of("paymentDate", YEAR + "-03-20", "amount", 1720000,
                "paymentMethod", "TRANSFER", "pph23Withheld", 20000);
        JsonNode paid = parse(post("/api/invoices/" + id + "/payments", rest));
        assertThat(paid.get("status").asText()).isEqualTo("PAID");
        assertThat(paid.get("paidAt").isNull()).isFalse();
        assertThat(paid.get("balanceDue").decimalValue()).isEqualByComparingTo("0");
        assertThat(paid.get("payments").get(1).get("cashAmount").decimalValue()).isEqualByComparingTo("1700000");
        // Recording a payment posts no journal: still only the revenue-recognition draft.
        assertThat(sourceTransactions(id)).hasSize(1);

        assertApiError(post("/api/invoices/" + id + "/cancel", null), 409, "CONFLICT");
        assertApiError(post("/api/invoices/" + id + "/payments", partial), 409, "CONFLICT");
    }

    @Test
    @DisplayName("Invoice draft edit, list filters, cancel and delete; edit after send is 409")
    void testInvoiceEditListCancelDelete() throws Exception {
        Product product = product();
        String clientCode = createClient();
        JsonNode client = parse(get("/api/clients?search=" + clientCode)).get("items").get(0);

        Map<String, Object> request = invoiceRequest(clientCode, YEAR + "-04-01", YEAR + "-04-30", List.of(
                Map.of("description", "Awal", "unitPrice", 100000, "productCode", product.getCode())));
        JsonNode first = parse(post("/api/invoices", request));
        String id = first.get("id").asText();
        String number = first.get("invoiceNumber").asText();

        Map<String, Object> edit = invoiceRequest(clientCode, YEAR + "-04-02", YEAR + "-05-02", List.of(
                Map.of("description", "Revisi", "quantity", 3, "unitPrice", 200000, "productCode", product.getCode())));
        edit.put("notes", "Direvisi");
        APIResponse response = send(accessToken, "PUT", "/api/invoices/" + id, edit);
        assertThat(response.status()).as(response.text()).isEqualTo(200);
        JsonNode edited = parse(response);
        assertThat(edited.get("invoiceNumber").asText()).isEqualTo(number);
        assertThat(edited.get("invoiceDate").asText()).isEqualTo(YEAR + "-04-02");
        assertThat(edited.get("notes").asText()).isEqualTo("Direvisi");
        assertThat(edited.get("amount").decimalValue()).isEqualByComparingTo("600000");
        assertThat(edited.get("lines").size()).isEqualTo(1);

        JsonNode second = parse(post("/api/invoices", invoiceRequest(clientCode, YEAR + "-04-05", YEAR + "-05-05", List.of(
                Map.of("description", "Kedua", "unitPrice", 50000, "productCode", product.getCode())))));
        assertThat(post("/api/invoices/" + second.get("id").asText() + "/send", null).status()).isEqualTo(200);

        String clientId = client.get("id").asText();
        JsonNode all = parse(get("/api/invoices?clientId=" + clientId));
        assertThat(all.get("totalElements").asLong()).isEqualTo(2);
        assertThat(all.get("items").get(0).get("invoiceNumber").asText()).isEqualTo(second.get("invoiceNumber").asText());
        JsonNode drafts = parse(get("/api/invoices?clientId=" + clientId + "&status=draft"));
        assertThat(drafts.get("totalElements").asLong()).isEqualTo(1);
        assertThat(drafts.get("items").get(0).get("id").asText()).isEqualTo(id);
        assertThat(parse(get("/api/invoices?clientId=" + clientId + "&page=1&size=1")).get("totalPages").asInt()).isEqualTo(2);

        assertApiError(send(accessToken, "PUT", "/api/invoices/" + second.get("id").asText(), edit), 409, "CONFLICT");
        assertApiError(send(accessToken, "DELETE", "/api/invoices/" + second.get("id").asText(), null), 409, "CONFLICT");

        assertThat(parse(post("/api/invoices/" + second.get("id").asText() + "/cancel", null)).get("status").asText())
                .isEqualTo("CANCELLED");
        assertThat(send(accessToken, "DELETE", "/api/invoices/" + second.get("id").asText(), null).status()).isEqualTo(204);
        assertThat(send(accessToken, "DELETE", "/api/invoices/" + id, null).status()).isEqualTo(204);
        assertApiError(get("/api/invoices/" + id), 404, "NOT_FOUND");
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices WHERE id_client = ?::uuid", Integer.class, clientId))
                .isZero();
    }

    @Test
    @DisplayName("Invoice validation: unknown client 404, missing client/dates 400, unknown product 404; send needs a product")
    void testInvoiceValidation() throws Exception {
        String clientCode = createClient();
        long before = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices", Long.class);

        Map<String, Object> noClient = invoiceRequest(clientCode, YEAR + "-05-01", YEAR + "-05-31", List.of());
        noClient.remove("clientCode");
        noClient.put("amount", 1000);
        assertApiError(post("/api/invoices", noClient), 400, "INVALID_REQUEST");

        Map<String, Object> unknownClient = invoiceRequest("NOPE-" + shortId(), YEAR + "-05-01", YEAR + "-05-31", List.of());
        unknownClient.put("amount", 1000);
        assertApiError(post("/api/invoices", unknownClient), 404, "NOT_FOUND");

        Map<String, Object> noDates = new HashMap<>();
        noDates.put("clientCode", clientCode);
        APIResponse response = post("/api/invoices", noDates);
        assertApiError(response, 400, "VALIDATION_ERROR");
        assertThat(parse(response).get("fieldErrors").get("invoiceDate").asText()).isEqualTo("Tanggal invoice wajib diisi");

        assertApiError(post("/api/invoices", invoiceRequest(clientCode, YEAR + "-05-01", YEAR + "-05-31", List.of())), 400,
                "INVALID_REQUEST");
        assertApiError(post("/api/invoices", invoiceRequest(clientCode, YEAR + "-05-01", YEAR + "-05-31", List.of(
                Map.of("description", "X", "unitPrice", 1, "productCode", "NO-SUCH-PRODUCT")))), 404, "NOT_FOUND");
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices", Long.class)).isEqualTo(before);

        // A line without a product cannot be sent: the service names the problem, API answers 409 and stays DRAFT.
        JsonNode noProduct = parse(post("/api/invoices", invoiceRequest(clientCode, YEAR + "-05-01", YEAR + "-05-31", List.of(
                Map.of("description", "Tanpa produk", "unitPrice", 1000)))));
        response = post("/api/invoices/" + noProduct.get("id").asText() + "/send", null);
        assertApiError(response, 409, "CONFLICT");
        assertThat(parse(response).get("message").asText()).contains("has no income account");
        assertThat(parse(get("/api/invoices/" + noProduct.get("id").asText())).get("status").asText()).isEqualTo("DRAFT");
    }

    @Test
    @DisplayName("Invoice endpoints enforce scopes: invoices:read cannot write, clients:write cannot read invoices")
    void testInvoiceScopes() throws Exception {
        String clientCode = createClient();
        Map<String, Object> request = invoiceRequest(clientCode, YEAR + "-06-01", YEAR + "-06-30", List.of());
        request.put("amount", 1000);
        long before = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices", Long.class);

        String readOnly = serviceToken("invoices:read");
        assertThat(send(readOnly, "POST", "/api/invoices", request).status()).isEqualTo(403);
        assertThat(apiContext.get("/api/invoices", RequestOptions.create().setHeader("Authorization", "Bearer " + readOnly)).status())
                .isEqualTo(200);
        String other = serviceToken("clients:write");
        assertThat(apiContext.get("/api/invoices", RequestOptions.create().setHeader("Authorization", "Bearer " + other)).status())
                .isEqualTo(403);
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices", Long.class)).isEqualTo(before);
    }

    // --- Helpers ---

    private Product product() {
        Product product = new Product();
        product.setCode("SVC-API-" + shortId());
        product.setName("Jasa API");
        product.setUnit("paket");
        product.setTrackInventory(false);
        product.setSalesAccount(chartOfAccountRepository.findByAccountCode("4.1.01").orElseThrow());
        return productRepository.save(product);
    }

    private String createClient() throws Exception {
        String code = "CL-" + shortId();
        APIResponse response = post("/api/clients", Map.of("code", code, "name", "PT Pelanggan " + code));
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        return code;
    }

    private Map<String, Object> invoiceRequest(String clientCode, String date, String due, List<Map<String, Object>> lines) {
        Map<String, Object> request = new HashMap<>();
        request.put("clientCode", clientCode);
        request.put("invoiceDate", date);
        request.put("dueDate", due);
        if (!lines.isEmpty()) {
            request.put("lines", lines);
        }
        return request;
    }

    private List<String> sourceTransactions(String invoiceId) {
        return jdbcTemplate.queryForList("""
                SELECT status || '|' || transaction_date || '|' || amount FROM transactions
                WHERE source_document_type = 'INVOICE' AND source_document_id = ?::uuid ORDER BY transaction_date""",
                String.class, invoiceId);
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
        return deviceAuthService.createServiceToken(admin, "invapi-" + shortId(), "invapi", scopes, 60).getTokenHash();
    }

    private String authenticateViaDeviceFlow() throws Exception {
        Map<String, String> codeRequest = new HashMap<>();
        codeRequest.put("clientId", "invoice-api-test");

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

        page.locator("input[name='deviceName']").fill("Invoice API Test Device");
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
