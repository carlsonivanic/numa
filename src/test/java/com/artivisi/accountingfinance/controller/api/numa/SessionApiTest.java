package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.repository.UserRepository;
import com.artivisi.accountingfinance.security.TotpService;
import com.artivisi.accountingfinance.service.DeviceAuthService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.CookieManager;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

/** Real HTTP, so the servlet filters run in their real order. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "app.mfa.enabled=true")
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class SessionApiTest {

    private static final String SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

    @LocalServerPort
    private int port;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private TotpService totpService;
    @Autowired
    private DeviceAuthService deviceAuthService;

    private final JsonMapper json = JsonMapper.builder().build();
    private final HttpClient client = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();

    @AfterEach
    void restoreUsers() {
        update("admin", u -> {
            u.setMfaEnabled(false);
            u.setMfaSecret(null);
        });
        update("staff", u -> u.setPasswordChangeRequired(false));
    }

    @Test
    void anonymousGetsCsrfAndNothingElse() throws Exception {
        JsonNode session = session();
        assertThat(session.get("status").asString()).isEqualTo("ANONYMOUS");
        assertThat(session.get("csrf").get("token").asString()).isNotBlank();
        assertThat(session.get("permissions")).isEmpty();
        assertThat(session.has("company")).isFalse();
        assertThat(get("/api/numa/home").statusCode()).isEqualTo(401);
    }

    @Test
    void pendingSecondFactorIsRefusedOnNewAndOldApi() throws Exception {
        enableMfa("admin");
        login("admin");

        assertThat(session().get("status").asString()).isEqualTo("MFA_VERIFY");
        assertThat(session().has("company")).isFalse();
        for (String path : new String[]{"/api/numa/home", "/api/clients"}) {
            HttpResponse<String> response = get(path);
            assertThat(response.statusCode()).as(path).isEqualTo(403);
            assertThat(response.body()).contains("mfa_required");
        }

        post("/mfa-verify", "code=" + totpService.generateCode(SECRET, totpService.currentStep()));

        assertThat(session().get("status").asString()).isEqualTo("OK");
        assertThat(get("/api/clients").statusCode()).isEqualTo(200);
    }

    @Test
    void requiredRoleWithoutEnrolmentIsRefused() throws Exception {
        login("admin");
        assertThat(session().get("status").asString()).isEqualTo("MFA_ENROLL");
        assertThat(get("/api/clients").body()).contains("mfa_enrollment_required");
    }

    @Test
    void pendingPasswordChangeIsRefused() throws Exception {
        update("staff", u -> u.setPasswordChangeRequired(true));
        login("staff");
        assertThat(session().get("status").asString()).isEqualTo("PASSWORD_CHANGE");
        HttpResponse<String> response = get("/api/clients");
        assertThat(response.statusCode()).isEqualTo(403);
        assertThat(response.body()).contains("password_change_required");
    }

    @Test
    void sessionGetsOnlyTheScopesOfItsPermissions() throws Exception {
        login("employee");
        assertThat(session().get("status").asString()).isEqualTo("OK");
        assertThat(get("/api/clients").statusCode()).isEqualTo(403);
    }

    @Test
    void postWithoutCsrfIsRefused() throws Exception {
        login("staff");
        HttpResponse<String> response = client.send(request("/api/clients")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{}")).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(403);
    }

    @Test
    void bearerTokenIsUnchangedByMfaAndSession() throws Exception {
        enableMfa("admin");
        String token = deviceAuthService.createAccessToken(
                userRepository.findByUsername("admin").orElseThrow(), "test", "test").getTokenHash();
        HttpResponse<String> response = client.send(request("/api/clients")
                .header("Authorization", "Bearer " + token).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
    }

    private void enableMfa(String username) {
        update(username, u -> {
            u.setMfaEnabled(true);
            u.setMfaSecret(SECRET);
        });
    }

    private void update(String username, Consumer<User> change) {
        User user = userRepository.findByUsername(username).orElseThrow();
        change.accept(user);
        userRepository.save(user);
    }

    private void login(String username) throws Exception {
        post("/login", "username=" + username + "&password=admin");
    }

    private JsonNode session() throws Exception {
        return json.readTree(get("/api/numa/session").body());
    }

    private HttpRequest.Builder request(String path) {
        // Own client address per test instance: the login rate limit is per IP.
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("X-Forwarded-For", "10.1." + (hashCode() >>> 8 & 255) + "." + (hashCode() & 255));
    }

    private HttpResponse<String> get(String path) throws Exception {
        return client.send(request(path).build(), HttpResponse.BodyHandlers.ofString());
    }

    private void post(String path, String form) throws Exception {
        JsonNode csrf = session().get("csrf");
        HttpResponse<String> response = client.send(request(path)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header(csrf.get("headerName").asString(), URLEncoder.encode(csrf.get("token").asString(), StandardCharsets.UTF_8))
                .POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(302);
    }
}
