package com.artivisi.accountingfinance.service.numa;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Permission checks that depend on data, so @PreAuthorize cannot express them. */
public final class NumaAccess {

    private NumaAccess() {}

    public static boolean can(String permission) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> permission.equals(a.getAuthority()));
    }

    public static void require(String permission) {
        if (!can(permission)) {
            throw new AccessDeniedException("Missing permission " + permission);
        }
    }
}
