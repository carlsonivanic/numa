package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.functional.service.ServiceTestDataInitializer;
import com.artivisi.accountingfinance.ui.PlaywrightTestBase;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * A company that books salaries with manual journals has no payroll template. The pages that reconcile
 * salaries against payroll say so instead of failing: a transactional lookup that throws marks the whole
 * request's transaction rollback-only, which used to end these pages in 409 or 500.
 *
 * <p>The template id points nowhere for this context, and the seeded template is renamed for the test.
 * Year 2010 is a functional-DB year of TaxFilingCheckTest; this class only reads it.
 */
@Import(ServiceTestDataInitializer.class)
@TestPropertySource(properties = "app.payroll.template-id=00000000-0000-0000-0000-00000000dead")
@DisplayName("Pages that need the payroll template, without one")
class MissingPayrollTemplateTest extends PlaywrightTestBase {

    private static final String NAME = "Post Gaji Bulanan";
    private static final String HIDDEN = "Post Gaji Bulanan (test hidden)";

    @Autowired private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void hideTemplate() {
        jdbcTemplate.update("UPDATE journal_templates SET template_name = ? WHERE template_name = ?", HIDDEN, NAME);
    }

    @AfterEach
    void restoreTemplate() {
        jdbcTemplate.update("UPDATE journal_templates SET template_name = ? WHERE template_name = ?", NAME, HIDDEN);
    }

    @Test
    @DisplayName("payroll reconciliation, self-test and tax audit show 'not configured'")
    void pagesShowNotConfigured() {
        loginAsAdmin();

        assertThat(page.navigate(baseUrl() + "/payroll/reconciliation?year=2010").status()).isEqualTo(200);
        assertThat(page.locator("[data-testid='reconciliation-not-configured']")).containsText("template payroll tidak ditemukan");

        assertThat(page.navigate(baseUrl() + "/reports/self-test?year=2010").status()).isEqualTo(200);
        assertThat(page.locator("body")).containsText("Belum dikonfigurasi");

        assertThat(page.navigate(baseUrl() + "/tax-audit?year=2010").status()).isEqualTo(200);
        assertThat(page.locator("[data-testid='tax-audit-payroll-not-configured']")).isVisible();

        assertThat(page.navigate(baseUrl() + "/reports/spt-checklist?year=2010").status()).isEqualTo(200);
    }
}
