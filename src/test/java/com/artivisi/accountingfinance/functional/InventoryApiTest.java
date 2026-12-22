package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.functional.manufacturing.CoffeeTestDataInitializer;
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

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

@DisplayName("Inventory & Product API - Functional Tests")
@Import(CoffeeTestDataInitializer.class)
class InventoryApiTest extends PlaywrightTestBase {

    private static final int YEAR = 2212;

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
    @DisplayName("FIFO flow: purchase 10 @100k and 5 @120k, sell 12 -> COGS 1,240,000, balance 3 units worth 360,000, DRAFT journal; overselling is rejected")
    void testFifoPurchaseSaleFlow() throws Exception {
        JsonNode product = createProduct("FIFO-" + shortId(), "FIFO");
        String productId = product.get("id").asText();
        assertThat(product.get("costingMethod").asText()).isEqualTo("FIFO");
        assertThat(product.get("inventoryAccountCode").asText()).isEqualTo("1.1.20");
        assertThat(product.get("cogsAccountCode").asText()).isEqualTo("5.1.01");
        assertThat(product.get("salesAccountCode").asText()).isEqualTo("4.1.01");

        JsonNode p1 = parse(expect(post("/api/inventory/purchases", movement(product, YEAR + "-03-01", 10, "unitCost", 100000)), 201));
        assertThat(p1.get("transactionType").asText()).isEqualTo("PURCHASE");
        assertThat(p1.get("totalCost").decimalValue()).isEqualByComparingTo("1000000");
        assertThat(p1.get("balanceAfter").decimalValue()).isEqualByComparingTo("10");
        assertThat(p1.get("journalStatus").asText()).isEqualTo("DRAFT");
        // by productCode instead of productId
        Map<String, Object> second = movement(product, YEAR + "-03-05", 5, "unitCost", 120000);
        second.remove("productId");
        second.put("productCode", product.get("code").asText());
        expect(post("/api/inventory/purchases", second), 201);

        JsonNode sale = parse(expect(post("/api/inventory/sales", movement(product, YEAR + "-03-10", 12, "unitPrice", 150000)), 201));
        assertThat(sale.get("transactionType").asText()).isEqualTo("SALE");
        assertThat(sale.get("totalCost").decimalValue()).isEqualByComparingTo("1240000");
        assertThat(sale.get("unitPrice").decimalValue()).isEqualByComparingTo("150000");
        assertThat(sale.get("balanceAfter").decimalValue()).isEqualByComparingTo("3");
        assertThat(sale.get("totalCostAfter").decimalValue()).isEqualByComparingTo("360000");
        assertThat(sale.get("journalStatus").asText()).isEqualTo("DRAFT");
        assertThat(sale.get("journalTransactionId").asText()).isNotBlank();
        assertThat(sale.get("journalTransactionNumber").asText()).isNotBlank();

        JsonNode detail = parse(expect(get("/api/inventory/transactions/" + sale.get("id").asText()), 200));
        assertThat(detail.get("journalTransactionId").asText()).isEqualTo(sale.get("journalTransactionId").asText());
        assertThat(detail.get("productCode").asText()).isEqualTo(product.get("code").asText());

        JsonNode balances = parse(expect(get("/api/inventory/balances?search=" + product.get("code").asText()), 200));
        assertThat(balances.get("totalElements").asInt()).isEqualTo(1);
        JsonNode balance = balances.get("items").get(0);
        assertThat(balance.get("productId").asText()).isEqualTo(productId);
        assertThat(balance.get("quantity").decimalValue()).isEqualByComparingTo("3");
        assertThat(balance.get("averageCost").decimalValue()).isEqualByComparingTo("120000");
        assertThat(balance.get("totalValue").decimalValue()).isEqualByComparingTo("360000");

        JsonNode txs = parse(expect(get("/api/inventory/transactions?productId=" + productId + "&size=2"), 200));
        assertThat(txs.get("totalElements").asInt()).isEqualTo(3);
        assertThat(txs.get("items").size()).isEqualTo(2);

        JsonNode layers = parse(expect(get("/api/inventory/products/" + productId + "/fifo-layers"), 200));
        assertThat(layers.size()).isEqualTo(2);
        assertThat(layers.get(0).get("fullyConsumed").asBoolean()).isTrue();
        assertThat(layers.get(1).get("remainingQuantity").decimalValue()).isEqualByComparingTo("3");
        assertThat(layers.get(1).get("unitCost").decimalValue()).isEqualByComparingTo("120000");

        // overselling: only 3 left
        APIResponse oversell = post("/api/inventory/sales", movement(product, YEAR + "-03-11", 4, "unitPrice", 150000));
        assertThat(oversell.status()).as(oversell.text()).isEqualTo(400);
        assertThat(oversell.text()).contains("Not enough stock");
        JsonNode after = parse(expect(get("/api/inventory/balances?search=" + product.get("code").asText()), 200));
        assertThat(after.get("items").get(0).get("quantity").decimalValue()).isEqualByComparingTo("3");
    }

    @Test
    @DisplayName("Adjustments need direction and reason; IN needs unit cost; OUT reduces the balance; purchase without unit cost is 400")
    void testAdjustmentsAndValidation() throws Exception {
        JsonNode product = createProduct("ADJ-" + shortId(), "WEIGHTED_AVERAGE");
        String code = product.get("code").asText();
        expect(post("/api/inventory/purchases", movement(product, YEAR + "-04-01", 10, "unitCost", 10000)), 201);

        Map<String, Object> noCost = movement(product, YEAR + "-04-01", 1, null, null);
        assertThat(post("/api/inventory/purchases", noCost).status()).isEqualTo(400);

        Map<String, Object> noDirection = movement(product, YEAR + "-04-02", 1, null, null);
        noDirection.put("notes", "Opname");
        assertThat(post("/api/inventory/adjustments", noDirection).status()).isEqualTo(400);

        Map<String, Object> noReason = movement(product, YEAR + "-04-02", 1, "unitCost", 10000);
        noReason.put("direction", "IN");
        assertThat(post("/api/inventory/adjustments", noReason).status()).isEqualTo(400);

        Map<String, Object> inNoCost = movement(product, YEAR + "-04-02", 1, null, null);
        inNoCost.put("direction", "IN");
        inNoCost.put("notes", "Opname");
        assertThat(post("/api/inventory/adjustments", inNoCost).status()).isEqualTo(400);

        Map<String, Object> out = movement(product, YEAR + "-04-03", 4, null, null);
        out.put("direction", "OUT");
        out.put("notes", "Rusak");
        JsonNode adj = parse(expect(post("/api/inventory/adjustments", out), 201));
        assertThat(adj.get("transactionType").asText()).isEqualTo("ADJUSTMENT_OUT");
        assertThat(adj.get("notes").asText()).isEqualTo("Rusak");
        assertThat(adj.get("balanceAfter").decimalValue()).isEqualByComparingTo("6");

        JsonNode balances = parse(expect(get("/api/inventory/balances?search=" + code), 200));
        assertThat(balances.get("items").get(0).get("quantity").decimalValue()).isEqualByComparingTo("6");
        assertThat(balances.get("items").get(0).get("totalValue").decimalValue()).isEqualByComparingTo("60000");
        assertThat(parse(expect(get("/api/inventory/transactions?productId=" + product.get("id").asText()), 200))
                .get("totalElements").asInt()).isEqualTo(2);
    }

    @Test
    @DisplayName("Products: create, duplicate code is 400, unknown account is 404, update, deactivate/activate, list filters, categories")
    void testProductAndCategoryLifecycle() throws Exception {
        String catCode = "CAT" + shortId();
        JsonNode cat = parse(expect(post("/api/products/categories",
                Map.of("code", catCode, "name", "Kategori API", "description", "uji")), 201));
        assertThat(cat.get("code").asText()).isEqualTo(catCode);
        assertThat(cat.get("active").asBoolean()).isTrue();
        assertThat(parse(expect(get("/api/products/categories?search=" + catCode), 200)).get("totalElements").asInt())
                .isEqualTo(1);

        String code = "PRD-" + shortId();
        Map<String, Object> body = productBody(code, "WEIGHTED_AVERAGE");
        body.put("categoryCode", catCode);
        body.put("sellingPrice", 25000);
        body.put("minimumStock", 5);
        JsonNode product = parse(expect(post("/api/products", body), 201));
        String id = product.get("id").asText();
        assertThat(product.get("categoryId").asText()).isEqualTo(cat.get("id").asText());
        assertThat(product.get("minimumStock").decimalValue()).isEqualByComparingTo("5");
        assertThat(product.get("sellingPrice").decimalValue()).isEqualByComparingTo("25000");
        assertThat(product.get("active").asBoolean()).isTrue();

        assertThat(post("/api/products", body).status()).isEqualTo(400);
        Map<String, Object> badAccount = productBody("PRD-" + shortId(), "FIFO");
        badAccount.put("cogsAccountCode", "9.9.99");
        assertThat(post("/api/products", badAccount).status()).isEqualTo(404);
        Map<String, Object> noName = productBody("PRD-" + shortId(), "FIFO");
        noName.put("name", "");
        assertThat(post("/api/products", noName).status()).isEqualTo(400);

        body.put("name", "Nama Baru");
        body.put("sellingPrice", 30000);
        JsonNode updated = parse(expect(put("/api/products/" + id, body), 200));
        assertThat(updated.get("name").asText()).isEqualTo("Nama Baru");
        assertThat(updated.get("sellingPrice").decimalValue()).isEqualByComparingTo("30000");
        assertThat(updated.get("active").asBoolean()).isTrue();

        assertThat(parse(expect(post("/api/products/" + id + "/deactivate", Map.of()), 200)).get("active").asBoolean()).isFalse();
        assertThat(parse(expect(get("/api/products?search=" + code + "&active=true"), 200)).get("totalElements").asInt()).isZero();
        JsonNode inactive = parse(expect(get("/api/products?search=" + code + "&active=false&categoryId=" + cat.get("id").asText()), 200));
        assertThat(inactive.get("items").get(0).get("id").asText()).isEqualTo(id);
        assertThat(parse(expect(post("/api/products/" + id + "/activate", Map.of()), 200)).get("active").asBoolean()).isTrue();
        assertThat(parse(expect(get("/api/products/" + id), 200)).get("name").asText()).isEqualTo("Nama Baru");
        assertThat(get("/api/products/" + UUID.randomUUID()).status()).isEqualTo(404);
    }

    @Test
    @DisplayName("Missing inventory:write scope is 403 on writes; inventory:read alone can read")
    void testScopes() throws Exception {
        JsonNode product = createProduct("SCP-" + shortId(), "FIFO");
        String readOnly = serviceToken("inventory:read");
        String other = serviceToken("bills:read");

        assertThat(withToken(readOnly, "GET", "/api/products", null).status()).isEqualTo(200);
        assertThat(withToken(readOnly, "GET", "/api/inventory/balances", null).status()).isEqualTo(200);
        assertThat(withToken(other, "GET", "/api/products", null).status()).isEqualTo(403);
        assertThat(withToken(readOnly, "POST", "/api/products", productBody("SCP-" + shortId(), "FIFO")).status()).isEqualTo(403);
        assertThat(withToken(readOnly, "POST", "/api/inventory/purchases",
                movement(product, YEAR + "-05-01", 1, "unitCost", 1000)).status()).isEqualTo(403);
        assertThat(withToken(readOnly, "POST", "/api/inventory/sales",
                movement(product, YEAR + "-05-01", 1, "unitPrice", 1000)).status()).isEqualTo(403);
        assertThat(parse(expect(get("/api/inventory/transactions?productId=" + product.get("id").asText()), 200))
                .get("totalElements").asInt()).isZero();
    }

    // ---------- helpers ----------

    private JsonNode createProduct(String code, String costing) throws Exception {
        return parse(expect(post("/api/products", productBody(code, costing)), 201));
    }

    private Map<String, Object> productBody(String code, String costing) {
        Map<String, Object> m = new HashMap<>();
        m.put("code", code);
        m.put("name", "Produk " + code);
        m.put("unit", "pcs");
        m.put("costingMethod", costing);
        m.put("trackInventory", true);
        m.put("inventoryAccountCode", "1.1.20");
        m.put("cogsAccountCode", "5.1.01");
        m.put("salesAccountCode", "4.1.01");
        return m;
    }

    private Map<String, Object> movement(JsonNode product, String date, int quantity, String priceField, Integer price) {
        Map<String, Object> m = new HashMap<>();
        m.put("productId", product.get("id").asText());
        m.put("date", date);
        m.put("quantity", quantity);
        if (priceField != null) {
            m.put(priceField, price);
        }
        return m;
    }

    private APIResponse expect(APIResponse response, int status) {
        assertThat(response.status()).as(response.text()).isEqualTo(status);
        return response;
    }

    private APIResponse get(String path) {
        return apiContext.get(path, RequestOptions.create().setHeader("Authorization", "Bearer " + accessToken));
    }

    private APIResponse post(String path, Object data) {
        return withToken(accessToken, "POST", path, data);
    }

    private APIResponse put(String path, Object data) {
        return withToken(accessToken, "PUT", path, data);
    }

    private APIResponse withToken(String token, String method, String path, Object data) {
        RequestOptions o = RequestOptions.create().setHeader("Authorization", "Bearer " + token)
                .setHeader("Content-Type", "application/json");
        if (data != null) {
            o.setData(data);
        }
        return switch (method) {
            case "GET" -> apiContext.get(path, o);
            case "PUT" -> apiContext.put(path, o);
            default -> apiContext.post(path, o);
        };
    }

    private JsonNode parse(APIResponse response) throws Exception {
        return objectMapper.readTree(response.text());
    }

    private String serviceToken(String scopes) {
        User admin = userRepository.findByUsername("admin").orElseThrow();
        return deviceAuthService.createServiceToken(admin, "invapi-" + shortId(), "invapi", scopes, 60).getTokenHash();
    }

    private static String shortId() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
    }

    private String authenticateViaDeviceFlow() throws Exception {
        APIResponse codeResponse = apiContext.post("/api/device/code", RequestOptions.create()
                .setHeader("Content-Type", "application/json").setData(Map.of("clientId", "inventory-api-test")));
        assertThat(codeResponse.ok()).isTrue();
        JsonNode codeData = objectMapper.readTree(codeResponse.text());

        loginAsAdmin();
        navigateTo("/device?code=" + codeData.get("userCode").asText());
        waitForPageLoad();
        page.locator("input[name='deviceName']").fill("Inventory API Test Device");
        page.locator("button[type='submit']:has-text('Otorisasi Perangkat')").click();
        waitForPageLoad();

        AtomicReference<String> tokenRef = new AtomicReference<>();
        await().atMost(Duration.ofSeconds(20)).pollInterval(Duration.ofSeconds(2)).until(() -> {
            APIResponse r = apiContext.post("/api/device/token", RequestOptions.create()
                    .setHeader("Content-Type", "application/json")
                    .setData(Map.of("deviceCode", codeData.get("deviceCode").asText())));
            if (r.ok()) {
                tokenRef.set(objectMapper.readTree(r.text()).get("accessToken").asText());
                return true;
            }
            return false;
        });
        return tokenRef.get();
    }
}
