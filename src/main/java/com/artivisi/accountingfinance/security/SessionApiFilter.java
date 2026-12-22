package com.artivisi.accountingfinance.security;

import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Lets a web session use /api/**. It refuses a session with a pending second factor, enrolment or
 * password change, then gives this request only the SCOPE_* authorities that the user's permissions
 * allow. Bearer-token requests are not touched.
 *
 * <p>Runs after the Spring Security chain and MfaEnforcementFilter (which skips /api/), and before
 * PasswordChangeRequiredFilter, so the second factor is answered first.
 */
@Component
@Order(3)
@RequiredArgsConstructor
public class SessionApiFilter extends OncePerRequestFilter {

    private static final String SESSION_PATH = "/api/numa/session";

    private final UserRepository userRepository;
    private final SessionGate sessionGate;

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
        SecurityContext original = SecurityContextHolder.getContext();
        Authentication auth = original.getAuthentication();
        if (!path.startsWith("/api/") || SESSION_PATH.equals(path)
                || (authorization != null && authorization.startsWith("Bearer "))
                || auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            filterChain.doFilter(request, response);
            return;
        }

        User user = userRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) {
            filterChain.doFilter(request, response);
            return;
        }

        switch (sessionGate.status(request, auth, user)) {
            case MFA_VERIFY -> refuse(response,
                    "{\"error\":\"mfa_required\",\"message\":\"Enter your two-step login code first\"}");
            case MFA_ENROLL -> refuse(response,
                    "{\"error\":\"mfa_enrollment_required\",\"message\":\"Set up two-step login first\"}");
            case PASSWORD_CHANGE -> refuse(response, PasswordChangeRequiredFilter.API_REJECTION);
            default -> {
                // A new context object: the current one is the session's and must not be changed.
                SecurityContext widened = SecurityContextHolder.createEmptyContext();
                widened.setAuthentication(withScopes(auth));
                SecurityContextHolder.setContext(widened);
                try {
                    filterChain.doFilter(request, response);
                } finally {
                    SecurityContextHolder.setContext(original);
                }
            }
        }
    }

    private static Authentication withScopes(Authentication auth) {
        Set<String> permissions = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        List<GrantedAuthority> authorities = new ArrayList<>(auth.getAuthorities());
        for (ApiScope scope : ApiScope.values()) {
            if (scope.isGrantedTo(permissions)) {
                authorities.add(new SimpleGrantedAuthority("SCOPE_" + scope.scope()));
            }
        }
        return UsernamePasswordAuthenticationToken.authenticated(auth.getPrincipal(), null, authorities);
    }

    private static void refuse(HttpServletResponse response, String body) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("application/json");
        response.getWriter().write(body);
    }
}
