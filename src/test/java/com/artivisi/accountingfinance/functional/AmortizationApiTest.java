package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.functional.service.ServiceTestDataInitializer;
import com.artivisi.accountingfinance.repository.AmortizationScheduleRepository;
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

@DisplayName("Amortization API - Functional Tests")
@Import(ServiceTestDataInitializer.class)
class AmortizationApiTest extends PlaywrightTestBase {

    private static final int YEAR = 2209;
    private static final String UNEARNED = "2.1.04"; // Pendapatan Diterima Dimuka
    private static final String REVENUE = "4.1.02"; // Pendapatan Jasa Konsultasi

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private AmortizationScheduleRepository scheduleRepository;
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
    @DisplayName("Annual subscription: 12 monthly entries of 1,000,000; posting the first moves 1,000,000 from unearned revenue to revenue")
    void unearnedRevenueSubscriptionLifecycle() throws Exception {
        JsonNode created = createSchedule("UNEARNED_REVENUE", UNEARNED, REVENUE, 12000000, "MONTHLY");

        assertThat(created.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(created.get("scheduleType").asText()).isEqualTo("UNEARNED_REVENUE");
        assertThat(created.get("sourceAccountCode").asText()).isEqualTo(UNEARNED);
        assertThat(created.get("sourceAccountName").asText()).isEqualTo("Pendapatan Diterima Dimuka");
        assertThat(created.get("targetAccountCode").asText()).isEqualTo(REVENUE);
        assertThat(created.get("totalPeriods").asInt()).isEqualTo(12);
        assertThat(created.get("periodAmount").decimalValue()).isEqualByComparingTo("1000000");
        assertThat(created.get("remainingAmount").decimalValue()).isEqualByComparingTo("12000000");
        JsonNode entries = created.get("entries");
        assertThat(entries.size()).isEqualTo(12);
        for (int i = 0; i < 12; i++) {
            assertThat(entries.get(i).get("periodNumber").asInt()).isEqualTo(i + 1);
            assertThat(entries.get(i).get("amount").decimalValue()).isEqualByComparingTo("1000000");
            assertThat(entries.get(i).get("status").asText()).isEqualTo("PENDING");
            assertThat(entries.get(i).get("journalNumber").isNull()).isTrue();
        }
        assertThat(entries.get(0).get("periodStart").asText()).isEqualTo(YEAR + "-01-01");
        assertThat(entries.get(0).get("periodEnd").asText()).isEqualTo(YEAR + "-01-31");
        assertThat(entries.get(11).get("periodEnd").asText()).isEqualTo(YEAR + "-12-31");

        String id = created.get("id").asText();
        JsonNode read = parse(get("/api/amortization/schedules/" + id));
        assertThat(read.get("code").asText()).isEqualTo(created.get("code").asText());
        assertThat(read.get("entries").size()).isEqualTo(12);

        String firstEntryId = entries.get(0).get("id").asText();
        APIResponse posted = post("/api/amortization/schedules/" + id + "/entries/" + firstEntryId + "/post", Map.of());
        assertThat(posted.status()).as(posted.text()).isEqualTo(200);
        JsonNode entry = parse(posted);
        assertThat(entry.get("status").asText()).isEqualTo("POSTED");
        String journalNumber = entry.get("journalNumber").asText();
        assertThat(journalNumber).isNotBlank();

        List<Map<String, Object>> lines = jdbcTemplate.queryForList("""
                SELECT a.account_code, j.debit_amount, j.credit_amount FROM journal_entries j
                JOIN chart_of_accounts a ON a.id = j.id_account
                WHERE j.id_transaction = (SELECT id_transaction FROM journal_entries WHERE journal_number = ?)
                  AND j.posted_at IS NOT NULL""", journalNumber);
        assertThat(lines).hasSize(2);
        Map<String, Object> debit = lines.stream().filter(l -> ((java.math.BigDecimal) l.get("debit_amount")).signum() > 0).findFirst().orElseThrow();
        Map<String, Object> credit = lines.stream().filter(l -> ((java.math.BigDecimal) l.get("credit_amount")).signum() > 0).findFirst().orElseThrow();
        assertThat(debit.get("account_code")).isEqualTo(UNEARNED);
        assertThat((java.math.BigDecimal) debit.get("debit_amount")).isEqualByComparingTo("1000000");
        assertThat(credit.get("account_code")).isEqualTo(REVENUE);
        assertThat((java.math.BigDecimal) credit.get("credit_amount")).isEqualByComparingTo("1000000");

        JsonNode after = parse(get("/api/amortization/schedules/" + id));
        assertThat(after.get("completedPeriods").asInt()).isEqualTo(1);
        assertThat(after.get("amortizedAmount").decimalValue()).isEqualByComparingTo("1000000");
        assertThat(after.get("remainingAmount").decimalValue()).isEqualByComparingTo("11000000");
        assertThat(after.get("entries").get(0).get("journalNumber").asText()).isEqualTo(journalNumber);

        // posting twice is a state conflict
        assertThat(post("/api/amortization/schedules/" + id + "/entries/" + firstEntryId + "/post", Map.of()).status())
                .isEqualTo(409);
        // a posted schedule cannot be deleted
        assertThat(apiContext.delete("/api/amortization/schedules/" + id, auth()).status()).isEqualTo(409);

        // listing with filters
        JsonNode list = parse(get("/api/amortization/schedules?status=ACTIVE&scheduleType=UNEARNED_REVENUE&search="
                + created.get("code").asText()));
        assertThat(list.get("totalElements").asInt()).isEqualTo(1);
        assertThat(list.get("items").get(0).get("id").asText()).isEqualTo(id);
        assertThat(list.get("items").get(0).get("entries").isNull()).isTrue();
        assertThat(parse(get("/api/amortization/schedules?status=CANCELLED&search=" + created.get("code").asText()))
                .get("totalElements").asInt()).isZero();

        // cancel
        JsonNode cancelled = parse(post("/api/amortization/schedules/" + id + "/cancel", Map.of()));
        assertThat(cancelled.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(post("/api/amortization/schedules/" + id + "/cancel", Map.of()).status()).isEqualTo(409);
    }

    @Test
    @DisplayName("Skip one entry, post-all the rest, then an unposted schedule can be deleted")
    void skipPostAllAndDelete() throws Exception {
        JsonNode created = createSchedule("PREPAID_EXPENSE", "1.1.15", "5.1.05", 3000000, "QUARTERLY");
        assertThat(created.get("totalPeriods").asInt()).isEqualTo(4);
        String id = created.get("id").asText();
        String skipId = created.get("entries").get(0).get("id").asText();

        JsonNode skipped = parse(post("/api/amortization/schedules/" + id + "/entries/" + skipId + "/skip", Map.of()));
        assertThat(skipped.get("status").asText()).isEqualTo("SKIPPED");

        JsonNode all = parse(post("/api/amortization/schedules/" + id + "/entries/post-all?all=true", Map.of()));
        assertThat(all.get("entries").get(0).get("status").asText()).isEqualTo("SKIPPED");
        for (int i = 1; i < 4; i++) {
            assertThat(all.get("entries").get(i).get("status").asText()).isEqualTo("POSTED");
            assertThat(all.get("entries").get(i).get("journalNumber").asText()).isNotBlank();
        }
        assertThat(all.get("completedPeriods").asInt()).isEqualTo(3);

        JsonNode fresh = createSchedule("PREPAID_EXPENSE", "1.1.15", "5.1.05", 1200000, "MONTHLY");
        String freshId = fresh.get("id").asText();
        assertThat(apiContext.delete("/api/amortization/schedules/" + freshId, auth()).status()).isEqualTo(204);
        assertThat(get("/api/amortization/schedules/" + freshId).status()).isEqualTo(404);
        assertThat(scheduleRepository.findById(UUID.fromString(freshId))).isEmpty();
    }

    @Test
    @DisplayName("Validation: unknown account code is 404, bad amount 400, duplicate code 400, unknown enum 400")
    void validationErrors() throws Exception {
        Map<String, Object> ok = body("UNEARNED_REVENUE", UNEARNED, REVENUE, 1200000, "MONTHLY");

        Map<String, Object> unknown = new HashMap<>(ok);
        unknown.put("targetAccountCode", "9.9.99");
        APIResponse r = post("/api/amortization/schedules", unknown);
        assertThat(r.status()).as(r.text()).isEqualTo(404);
        assertThat(parse(r).get("message").asText()).contains("9.9.99");

        Map<String, Object> badAmount = new HashMap<>(ok);
        badAmount.put("totalAmount", 0);
        assertThat(post("/api/amortization/schedules", badAmount).status()).isEqualTo(400);

        Map<String, Object> badType = new HashMap<>(ok);
        badType.put("scheduleType", "NOPE");
        assertThat(post("/api/amortization/schedules", badType).status()).isEqualTo(400);

        Map<String, Object> sameAccount = new HashMap<>(ok);
        sameAccount.put("targetAccountCode", UNEARNED);
        r = post("/api/amortization/schedules", sameAccount);
        assertThat(r.status()).isEqualTo(400);
        assertThat(parse(r).get("message").asText()).isEqualTo("Source and target accounts must be different");

        assertThat(post("/api/amortization/schedules", ok).status()).isEqualTo(201);
        r = post("/api/amortization/schedules", ok);
        assertThat(r.status()).isEqualTo(400);
        assertThat(parse(r).get("message").asText()).isEqualTo("Schedule code already exists: " + ok.get("code"));
    }

    @Test
    @DisplayName("Scopes: amortization:read cannot write, other scopes cannot read, write scope cannot read")
    void scopes() throws Exception {
        JsonNode created = createSchedule("UNEARNED_REVENUE", UNEARNED, REVENUE, 1200000, "MONTHLY");
        String id = created.get("id").asText();
        String entryId = created.get("entries").get(0).get("id").asText();

        String readOnly = serviceToken("amortization:read");
        assertThat(call("GET", "/api/amortization/schedules", readOnly, null).status()).isEqualTo(200);
        assertThat(call("GET", "/api/amortization/schedules/" + id, readOnly, null).status()).isEqualTo(200);
        assertThat(call("POST", "/api/amortization/schedules", readOnly, body("UNEARNED_REVENUE", UNEARNED, REVENUE, 1200000, "MONTHLY")).status()).isEqualTo(403);
        assertThat(call("POST", "/api/amortization/schedules/" + id + "/entries/" + entryId + "/post", readOnly, Map.of()).status()).isEqualTo(403);
        assertThat(call("POST", "/api/amortization/schedules/" + id + "/cancel", readOnly, Map.of()).status()).isEqualTo(403);
        assertThat(call("DELETE", "/api/amortization/schedules/" + id, readOnly, null).status()).isEqualTo(403);

        String other = serviceToken("bills:read");
        assertThat(call("GET", "/api/amortization/schedules", other, null).status()).isEqualTo(403);
        assertThat(call("GET", "/api/amortization/schedules/" + id, other, null).status()).isEqualTo(403);

        // nothing changed
        JsonNode still = parse(get("/api/amortization/schedules/" + id));
        assertThat(still.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(still.get("entries").get(0).get("status").asText()).isEqualTo("PENDING");
    }

    // --- Helpers ---

    private Map<String, Object> body(String type, String source, String target, long total, String frequency) {
        Map<String, Object> m = new HashMap<>();
        m.put("code", "AMA-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        m.put("name", "Langganan Tahunan API");
        m.put("description", "Dibuat lewat API");
        m.put("scheduleType", type);
        m.put("sourceAccountCode", source);
        m.put("targetAccountCode", target);
        m.put("totalAmount", total);
        m.put("startDate", YEAR + "-01-01");
        m.put("endDate", YEAR + "-12-31");
        m.put("frequency", frequency);
        m.put("autoPost", false);
        m.put("postDay", 1);
        return m;
    }

    private JsonNode createSchedule(String type, String source, String target, long total, String frequency) throws Exception {
        APIResponse response = post("/api/amortization/schedules", body(type, source, target, total, frequency));
        assertThat(response.status()).as(response.text()).isEqualTo(201);
        return parse(response);
    }

    private RequestOptions auth() {
        return RequestOptions.create().setHeader("Authorization", "Bearer " + accessToken);
    }

    private APIResponse get(String path) {
        return apiContext.get(path, auth());
    }

    private APIResponse post(String path, Object data) {
        return call("POST", path, accessToken, data);
    }

    private APIResponse call(String method, String path, String token, Object data) {
        RequestOptions options = RequestOptions.create()
                .setHeader("Authorization", "Bearer " + token)
                .setHeader("Content-Type", "application/json");
        if (data != null) {
            options.setData(data);
        }
        return apiContext.fetch(path, options.setMethod(method));
    }

    private String serviceToken(String scopes) {
        User admin = userRepository.findByUsername("admin")
                .orElseThrow(() -> new IllegalStateException("Seeded user missing: admin"));
        return deviceAuthService.createServiceToken(admin, "amortization-api-" + UUID.randomUUID().toString().substring(0, 8), "amortization-api", scopes, 60).getTokenHash();
    }

    private JsonNode parse(APIResponse response) throws Exception {
        return objectMapper.readTree(response.text());
    }

    private String authenticateViaDeviceFlow() throws Exception {
        Map<String, String> codeRequest = new HashMap<>();
        codeRequest.put("clientId", "amortization-api-test");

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

        page.locator("input[name='deviceName']").fill("Amortization API Test Device");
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
