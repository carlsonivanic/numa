package com.artivisi.accountingfinance.controller.api.numa;

import com.artivisi.accountingfinance.service.numa.NumaHome;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/numa/home")
@Tag(name = "Numa", description = "Endpoints of the Numa web app")
@RequiredArgsConstructor
public class NumaHomeController {

    private final NumaHome home;

    @GetMapping
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    public NumaHome.Home home() {
        return home.home();
    }
}
