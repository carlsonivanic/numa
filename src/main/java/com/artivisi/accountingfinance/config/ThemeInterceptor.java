package com.artivisi.accountingfinance.config;

import com.artivisi.accountingfinance.service.CompanyConfigService;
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

    public ThemeInterceptor(ThemeConfig themeConfig, DemoModeConfig demoModeConfig,
                            CompanyConfigService companyConfigService) {
        this.themeConfig = themeConfig;
        this.demoModeConfig = demoModeConfig;
        this.companyConfigService = companyConfigService;
    }

    @Override
    public void postHandle(HttpServletRequest request, HttpServletResponse response,
                          Object handler, ModelAndView modelAndView) {
        if (modelAndView != null && !isRedirect(modelAndView)) {
            modelAndView.addObject("theme", themeConfig);
            modelAndView.addObject("demoMode", demoModeConfig.isDemoMode());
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
