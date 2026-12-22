package com.artivisi.accountingfinance.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.authentication.rememberme.TokenBasedRememberMeServices;

/**
 * "Ingat perangkat ini": a signed cookie that signs the browser back in for 30 days, second factor included.
 *
 * <p>The cookie is never issued by the login form itself: {@link #loginSuccess} does nothing, so a POST to
 * /login that carries any remember-me parameter cannot get a cookie with the password alone. The form only
 * records the request on the session ({@link #requestOnLogin}); {@link #issueIfRequested} sends the cookie once
 * the login is complete, after /mfa-verify accepted a code or straight away for a user without a second factor.
 * A session restored from this cookie therefore counts as verified (MfaEnforcementFilter).
 *
 * <p>The signature covers the user's password hash, so changing or resetting the password ends every
 * remembered device. Keluar clears the cookie on that browser.
 */
public class TrustedDeviceRememberMeServices extends TokenBasedRememberMeServices {

    /** Checkbox name on the login form. */
    public static final String FORM_PARAMETER = "rememberDevice";
    public static final String COOKIE_NAME = "numa-remember";
    public static final int VALIDITY_SECONDS = 30 * 24 * 60 * 60;

    static final String PENDING_SESSION_ATTRIBUTE = "REMEMBER_DEVICE_REQUESTED";

    public TrustedDeviceRememberMeServices(String key, UserDetailsService userDetailsService) {
        super(key, userDetailsService);
        setCookieName(COOKIE_NAME);
        setTokenValiditySeconds(VALIDITY_SECONDS);
        // Strict, like the session cookie, would drop the cookie on a link opened from mail or chat.
        setCookieCustomizer(cookie -> cookie.setAttribute("SameSite", "Lax"));
    }

    /** Issued only through {@link #issueIfRequested}, after the second factor. */
    @Override
    public void loginSuccess(HttpServletRequest request, HttpServletResponse response,
                             Authentication successfulAuthentication) {
        // never from the login form
    }

    /** Records the login form's checkbox on the session. */
    public void requestOnLogin(HttpServletRequest request) {
        String value = request.getParameter(FORM_PARAMETER);
        if (value != null && (value.equalsIgnoreCase("on") || value.equalsIgnoreCase("true"))) {
            request.getSession().setAttribute(PENDING_SESSION_ATTRIBUTE, Boolean.TRUE);
        }
    }

    /** Sends the cookie if the login form asked for it; call only once the login is complete. */
    public void issueIfRequested(HttpServletRequest request, HttpServletResponse response,
                                 Authentication authentication) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(PENDING_SESSION_ATTRIBUTE) == null) {
            return;
        }
        session.removeAttribute(PENDING_SESSION_ATTRIBUTE);
        onLoginSuccess(request, response, authentication);
    }
}
