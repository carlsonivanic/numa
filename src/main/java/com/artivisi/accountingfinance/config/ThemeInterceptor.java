package com.artivisi.accountingfinance.config;

import com.artivisi.accountingfinance.entity.User;
import com.artivisi.accountingfinance.repository.UserRepository;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.artivisi.accountingfinance.service.VersionInfoService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.view.RedirectView;

import java.util.Locale;

@Component
public class ThemeInterceptor implements HandlerInterceptor {

    private final ThemeConfig themeConfig;
    private final DemoModeConfig demoModeConfig;

    private final CompanyConfigService companyConfigService;
    private final UserRepository userRepository;
    private final VersionInfoService versionInfoService;

    public ThemeInterceptor(ThemeConfig themeConfig, DemoModeConfig demoModeConfig,
                            CompanyConfigService companyConfigService, UserRepository userRepository,
                            VersionInfoService versionInfoService) {
        this.themeConfig = themeConfig;
        this.demoModeConfig = demoModeConfig;
        this.companyConfigService = companyConfigService;
        this.userRepository = userRepository;
        this.versionInfoService = versionInfoService;
    }

    @Override
    public void postHandle(HttpServletRequest request, HttpServletResponse response,
                          Object handler, ModelAndView modelAndView) {
        if (modelAndView != null && !isRedirect(modelAndView)) {
            modelAndView.addObject("theme", themeConfig);
            modelAndView.addObject("demoMode", demoModeConfig.isDemoMode());
            // The account menu shows what the app shows: full name and company.
            if (request.getUserPrincipal() != null) {
                String username = request.getUserPrincipal().getName();
                modelAndView.addObject("shellUser", userRepository.findByUsername(username)
                        .map(User::getFullName).filter(n -> !n.isBlank()).orElse(username));
                modelAndView.addObject("shellVersion", versionInfoService.getVersion());
                modelAndView.addObject("shellCompany", companyConfigService.getConfig().getCompanyName());
            }
            if (modelAndView.getViewName() != null && modelAndView.getViewName().endsWith("print")) {
                // The letterhead of fragments/print-styles.html. Printed documents are in Indonesian for every reader.
                modelAndView.addObject("company", companyConfigService.getConfig());
                modelAndView.addObject("idLocale", Locale.of("id", "ID"));
            }
        }
    }

    /** Attributes added to a redirect's model are appended to the Location URL as query parameters. */
    private static boolean isRedirect(ModelAndView modelAndView) {
        String viewName = modelAndView.getViewName();
        return (viewName != null && viewName.startsWith("redirect:"))
                || modelAndView.getView() instanceof RedirectView;
    }
}
