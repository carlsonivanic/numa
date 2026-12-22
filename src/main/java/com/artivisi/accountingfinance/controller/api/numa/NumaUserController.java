package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.enums.AuditEventType;
import com.artivisi.accountingfinance.enums.Role;
import com.artivisi.accountingfinance.security.PasswordValidator;
import com.artivisi.accountingfinance.service.PasswordChangeException;
import com.artivisi.accountingfinance.service.PasswordChangeService;
import com.artivisi.accountingfinance.service.SecurityAuditService;
import com.artivisi.accountingfinance.service.UserService;
import com.artivisi.accountingfinance.security.MfaService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.artivisi.accountingfinance.service.numa.NumaPage;

import java.security.Principal;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Users, with the same checks and audit records as the old user pages. */
@RestController
@RequestMapping("/api/numa/users")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('USER_VIEW')")
public class NumaUserController {

    public record Request(
            @NotBlank @Size(min = 3, max = 100) String username,
            @NotBlank @Size(max = 255) String fullName,
            @Email @Size(max = 255) String email,
            @NotEmpty Set<Role> roles,
            String password) {}

    public record Password(@NotBlank String newPassword, @NotBlank String confirmPassword) {}

    public record Detail(UUID id, String username, String fullName, String email, boolean active, List<Role> roles,
                         boolean mfaEnabled, boolean passwordChangeRequired) {}

    public record RoleOption(Role role, String name, String description) {}

    private final UserService users;
    private final PasswordValidator passwordValidator;
    private final PasswordChangeService passwordChangeService;
    private final MfaService mfaService;
    private final SecurityAuditService audit;

    @GetMapping
    @Transactional(readOnly = true)
    public NumaPage<Detail> list(@RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        var result = users.search(q, PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 200), Sort.by("username")));
        return new NumaPage<>(result.map(NumaUserController::detail).toList(), result.getNumber(), result.getSize(),
                result.getTotalElements());
    }

    @GetMapping("/roles")
    public List<RoleOption> roles() {
        return Arrays.stream(Role.values())
                .map(r -> new RoleOption(r, r.name().charAt(0) + r.name().substring(1).toLowerCase(java.util.Locale.ROOT),
                        r.getDescription()))
                .toList();
    }

    @GetMapping("/{id}")
    public Detail get(@PathVariable UUID id) {
        return detail(user(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('USER_CREATE')")
    public Detail create(@Valid @RequestBody Request request) {
        var result = passwordValidator.validate(request.password());
        if (!result.isValid()) {
            throw new IllegalArgumentException(result.getErrorMessage());
        }
        User user = entity(request);
        user.setActive(true);
        user.setPassword(request.password());
        User saved = users.create(user, request.roles());
        audit.log(AuditEventType.USER_CREATED,
                "Created user: " + saved.getUsername() + " with roles: " + request.roles());
        audit.log(AuditEventType.PASSWORD_CHANGE_REQUIRED_SET,
                "Change at next login required for user: " + saved.getUsername());
        return detail(user(saved.getId()));
    }

    /** The password field is ignored here: use reset-password. */
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_EDIT')")
    public Detail update(@PathVariable UUID id, @Valid @RequestBody Request request) {
        User changes = entity(request);
        changes.setActive(user(id).getActive());
        users.update(id, changes, request.roles());
        audit.log(AuditEventType.USER_UPDATED,
                "Updated user: " + request.username() + " (id: " + id + ") with roles: " + request.roles());
        return detail(user(id));
    }

    @PostMapping("/{id}/toggle-active")
    @PreAuthorize("hasAuthority('USER_EDIT')")
    public Detail toggle(@PathVariable UUID id, Principal me) {
        User user = user(id);
        if (user.getUsername().equals(me.getName())) {
            throw new IllegalStateException("You cannot deactivate your own user.");
        }
        users.toggleActive(id);
        audit.log(AuditEventType.USER_STATUS_CHANGED, "User " + user.getUsername() + " (id: " + id + ") status changed");
        return detail(user(id));
    }

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasAuthority('USER_EDIT')")
    public Detail resetPassword(@PathVariable UUID id, @Valid @RequestBody Password request, Principal me) {
        if (user(id).getUsername().equals(me.getName())) {
            throw new IllegalStateException("Change your own password on the password page.");
        }
        try {
            passwordChangeService.setByAdministrator(id, request.newPassword(), request.confirmPassword(), me.getName());
        } catch (PasswordChangeException e) {
            throw new IllegalArgumentException(e.getMessage(), e);
        }
        return detail(user(id));
    }

    @PostMapping("/{id}/mfa-reset")
    @PreAuthorize("hasAuthority('USER_EDIT')")
    public Detail resetMfa(@PathVariable UUID id, Principal me) {
        User user = user(id);
        if (Boolean.TRUE.equals(user.getMfaEnabled())) {
            mfaService.adminReset(user, me.getName());
        }
        return detail(user(id));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_DELETE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        String username = user(id).getUsername();
        users.delete(id);
        audit.log(AuditEventType.USER_DELETED, "Deleted user: " + username + " (id: " + id + ")");
    }

    private User user(UUID id) {
        return users.findById(id)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("User not found: " + id));
    }

    private static User entity(Request r) {
        User user = new User();
        user.setUsername(r.username());
        user.setFullName(r.fullName());
        user.setEmail(r.email() == null || r.email().isBlank() ? null : r.email());
        return user;
    }

    private static Detail detail(User u) {
        return new Detail(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(), Boolean.TRUE.equals(u.getActive()),
                u.getRoles().stream().sorted().toList(), Boolean.TRUE.equals(u.getMfaEnabled()),
                Boolean.TRUE.equals(u.getPasswordChangeRequired()));
    }
}
