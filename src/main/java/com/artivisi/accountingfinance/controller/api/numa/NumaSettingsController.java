package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.service.numa.NumaSettings;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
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
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/numa/settings")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('SETTINGS_VIEW')")
public class NumaSettingsController {

    private final NumaSettings numa;

    @GetMapping("/company")
    public NumaSettings.Company company() {
        return numa.company();
    }

    @PutMapping("/company")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    public NumaSettings.Company update(@Valid @RequestBody NumaSettings.CompanyRequest request) {
        return numa.update(request);
    }

    @PostMapping("/company/logo")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    public NumaSettings.Company logo(@RequestParam("file") MultipartFile file) throws IOException {
        return numa.uploadLogo(file);
    }

    @DeleteMapping("/company/logo")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    public NumaSettings.Company deleteLogo() throws IOException {
        return numa.deleteLogo();
    }

    @GetMapping("/bank-accounts")
    public List<NumaSettings.Bank> banks() {
        return numa.banks();
    }

    @PostMapping("/bank-accounts")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    public NumaSettings.Bank createBank(@Valid @RequestBody NumaSettings.BankRequest request) {
        return numa.createBank(request);
    }

    @PutMapping("/bank-accounts/{id}")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    public NumaSettings.Bank updateBank(@PathVariable UUID id, @Valid @RequestBody NumaSettings.BankRequest request) {
        return numa.updateBank(id, request);
    }

    @PostMapping("/bank-accounts/{id}/{action:default|activate|deactivate}")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    public NumaSettings.Bank bankAction(@PathVariable UUID id, @PathVariable String action) {
        return numa.bankAction(id, action);
    }

    @DeleteMapping("/bank-accounts/{id}")
    @PreAuthorize("hasAuthority('SETTINGS_EDIT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBank(@PathVariable UUID id) {
        numa.deleteBank(id);
    }
}
