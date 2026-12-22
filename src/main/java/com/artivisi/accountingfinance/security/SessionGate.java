package com.artivisi.accountingfinance.security;

import com.artivisi.accountingfinance.entity.User;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.RememberMeAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

/**
 * What a signed-in web session still has to do before it can use the API. Same rules as
 * MfaEnforcementFilter and PasswordChangeRequiredFilter apply to web pages.
 */
@Component
@RequiredArgsConstructor
public class SessionGate {

    public enum Status { ANONYMOUS, MFA_VERIFY, MFA_ENROLL, PASSWORD_CHANGE, OK }

    private final MfaService mfaService;

    public Status status(HttpServletRequest request, Authentication auth, User user) {
        if (mfaService.isEnabled()) {
            // A remember-me cookie is issued only after the second factor.
            if (mfaService.mustVerify(user) && !isVerified(request, user)
                    && !(auth instanceof RememberMeAuthenticationToken)) {
                return Status.MFA_VERIFY;
            }
            if (mfaService.mustEnroll(user)) {
                return Status.MFA_ENROLL;
            }
        }
        return Boolean.TRUE.equals(user.getPasswordChangeRequired()) ? Status.PASSWORD_CHANGE : Status.OK;
    }

    private static boolean isVerified(HttpServletRequest request, User user) {
        HttpSession session = request.getSession(false);
        return session != null && user.getUsername()
                .equals(session.getAttribute(MfaEnforcementFilter.VERIFIED_USER_SESSION_ATTRIBUTE));
    }
}
