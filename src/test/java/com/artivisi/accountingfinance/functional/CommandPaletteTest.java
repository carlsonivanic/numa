package com.artivisi.accountingfinance.functional;

import com.artivisi.accountingfinance.ui.PlaywrightTestBase;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.nio.file.Paths;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

/**
 * Cmd/Ctrl+K command palette: open, typo search, Enter navigation, recents, Esc, "/" shortcut.
 */
@DisplayName("Command palette")
class CommandPaletteTest extends PlaywrightTestBase {

    private static final Path SHOTS = Paths.get("docs/smart-search/screenshots");

    private Locator dialog() {
        return page.locator("#palette-dialog");
    }

    private void openPalette() {
        page.keyboard().press("Control+k");
        assertThat(dialog()).isVisible();
        assertThat(page.locator("#palette-input")).isFocused();
    }

    @Test
    @DisplayName("Ctrl+K opens, a typo finds the page, Enter navigates, recents list it, Esc closes and restores focus")
    void typoSearchNavigatesAndRemembersRecent() {
        loginAsAdmin();
        navigateTo("/dashboard");
        waitForPageLoad();

        openPalette();
        page.locator("#palette-input").fill("pnggajian");
        Locator payroll = page.locator("#palette-list a[role='option']", new Page.LocatorOptions().setHasText("Penggajian"));
        assertThat(payroll.first()).isVisible();
        assertThat(page.locator("#palette-list a[aria-selected='true']").first()).containsText("Penggajian");

        page.keyboard().press("Enter");
        page.waitForURL("**/payroll");

        waitForPageLoad();
        openPalette();
        Locator recent = page.locator("[role='group'][aria-label='Terakhir dibuka'] a[role='option']");
        assertThat(recent.first()).containsText("Penggajian");
        assertThat(page.locator("[role='group'][aria-label='Aksi cepat'] a[role='option']").first()).isVisible();

        page.keyboard().press("Escape");
        assertThat(dialog()).isHidden();
        assertThat(page.locator("body")).isFocused();
    }

    @Test
    @DisplayName("Esc returns focus to the element focused before opening; '/' in a text input does not open")
    void slashIgnoredInInputAndEscRestoresFocus() {
        loginAsAdmin();
        navigateTo("/templates/new");
        waitForPageLoad();

        Locator field = page.locator("input[type='text']").first();
        field.focus();
        field.press("/");
        assertThat(dialog()).isHidden();
        assertThat(field).hasValue("/");

        openPalette();
        page.keyboard().press("Escape");
        assertThat(dialog()).isHidden();
        assertThat(field).isFocused();

        page.locator("body").click(new Locator.ClickOptions().setPosition(1, 1));
        field.blur();
        page.keyboard().press("/");
        assertThat(dialog()).isVisible();
    }

    @Test
    @DisplayName("Arrow keys move the active row across groups; Ctrl+K toggles closed")
    void arrowKeysMoveActiveRow() {
        loginAsAdmin();
        navigateTo("/dashboard");
        waitForPageLoad();
        openPalette();
        page.locator("#palette-input").fill("gaji");
        Locator rows = page.locator("#palette-list a[role='option']");
        assertThat(rows.first()).isVisible();
        assertThat(rows.first()).hasAttribute("aria-selected", "true");
        page.keyboard().press("ArrowDown");
        assertThat(rows.nth(1)).hasAttribute("aria-selected", "true");
        assertThat(page.locator("#palette-input")).hasAttribute("aria-activedescendant", "palette-opt-1");
        page.keyboard().press("ArrowUp");
        assertThat(rows.first()).hasAttribute("aria-selected", "true");
        page.keyboard().press("Control+k");
        assertThat(dialog()).isHidden();
    }

    @Test
    @DisplayName("Screenshots: desktop results, desktop empty with recents, mobile 390")
    void screenshots() {
        loginAsAdmin();
        page.setViewportSize(1280, 800);
        navigateTo("/dashboard");
        waitForPageLoad();

        // Seed a recent item by opening a page through the palette.
        openPalette();
        page.locator("#palette-input").fill("pnggajian");
        assertThat(page.locator("#palette-list a[role='option']").first()).isVisible();
        page.keyboard().press("Enter");
        page.waitForURL("**/payroll");
        waitForPageLoad();

        openPalette();
        assertThat(page.locator("[role='group'][aria-label='Aksi cepat'] a[role='option']").first()).isVisible();
        page.screenshot(new Page.ScreenshotOptions().setPath(SHOTS.resolve("desktop-empty-recents.png")));

        page.locator("#palette-input").fill("penjualan");
        assertThat(page.locator("#palette-list a[role='option']").first()).isVisible();
        page.waitForTimeout(300);
        page.screenshot(new Page.ScreenshotOptions().setPath(SHOTS.resolve("desktop-results.png")));
        page.keyboard().press("Escape");

        page.setViewportSize(390, 800);
        page.locator("#palette-trigger-mobile").click();
        assertThat(dialog()).isVisible();
        page.locator("#palette-input").fill("penjualan");
        assertThat(page.locator("#palette-list a[role='option']").first()).isVisible();
        page.waitForTimeout(300);
        page.screenshot(new Page.ScreenshotOptions().setPath(SHOTS.resolve("mobile-390.png")));
    }
}
