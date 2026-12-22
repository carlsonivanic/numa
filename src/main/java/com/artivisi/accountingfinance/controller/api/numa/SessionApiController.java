package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.entity.CompanyConfig;
import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.repository.UserRepository;
import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.security.SessionGate;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/numa/session")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class SessionApiController {

    public record Csrf(String headerName, String parameterName, String token) {}

    public record SessionUser(String username, String fullName, String email, List<String> roles) {}

    public record Company(String name, String logoUrl, String npwp, Boolean isPkp) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Session(SessionGate.Status status, Csrf csrf, SessionUser user, List<String> permissions,
                          Company company, boolean passwordResetEnabled) {}

    private final UserRepository userRepository;
    private final SessionGate sessionGate;
    private final CompanyConfigService companyConfigService;

    @Value("${app.password-reset.enabled}")
    private boolean passwordResetEnabled;

    @GetMapping
    public Session session(HttpServletRequest request, Authentication auth, CsrfToken token) {
        // getToken() creates the token, so the client can post the sign-in form.
        Csrf csrf = new Csrf(token.getHeaderName(), token.getParameterName(), token.getToken());
        User user = auth == null || auth instanceof AnonymousAuthenticationToken ? null
                : userRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) {
            return new Session(SessionGate.Status.ANONYMOUS, csrf, null, List.of(), null, passwordResetEnabled);
        }
        SessionGate.Status status = sessionGate.status(request, auth, user);
        SessionUser sessionUser = new SessionUser(user.getUsername(), user.getFullName(), user.getEmail(),
                user.getRoles().stream().map(Enum::name).sorted().toList());
        if (status != SessionGate.Status.OK) {
            return new Session(status, csrf, sessionUser, List.of(), null, passwordResetEnabled);
        }
        CompanyConfig config = companyConfigService.getConfig();
        Company company = new Company(config.getCompanyName(),
                config.getCompanyLogoPath() == null || config.getCompanyLogoPath().isBlank()
                        ? null : "/settings/company/logo",
                config.getNpwp(), config.getIsPkp());
        return new Session(status, csrf, sessionUser,
                Permission.getPermissionsForRoles(user.getRoles()).stream().sorted().toList(),
                company, passwordResetEnabled);
    }
}
