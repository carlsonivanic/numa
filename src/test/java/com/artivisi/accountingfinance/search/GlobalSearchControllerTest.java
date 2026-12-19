package com.artivisi.accountingfinance.search;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import com.artivisi.accountingfinance.TestcontainersConfiguration;
import com.artivisi.accountingfinance.security.CspNonceFilter;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
@DisplayName("GlobalSearchController")
class GlobalSearchControllerTest {

    @Autowired
    private WebApplicationContext context;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(context.getBean(CspNonceFilter.class))
                .apply(springSecurity())
                .build();
    }

    @Test
    @DisplayName("anonymous request is rejected")
    void anonymousIsBlocked() throws Exception {
        mockMvc.perform(get("/search/palette").param("q", "gaji"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "admin", authorities = {"PAYROLL_VIEW", "ACCOUNT_VIEW", "TRANSACTION_CREATE"})
    @DisplayName("logged-in user gets the JSON contract")
    void jsonShape() throws Exception {
        String body = mockMvc.perform(get("/search/palette").param("q", "gaji"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.query").value("gaji"))
                .andExpect(jsonPath("$.tookMs").isNumber())
                .andExpect(jsonPath("$.groups[0].type").value("PAGE"))
                .andExpect(jsonPath("$.groups[0].label").value("Halaman"))
                .andExpect(jsonPath("$.groups[0].items[0].type").value("PAGE"))
                .andExpect(jsonPath("$.groups[0].items[0].id").value("nav-payroll"))
                .andExpect(jsonPath("$.groups[0].items[0].title").value("Penggajian"))
                .andExpect(jsonPath("$.groups[0].items[0].subtitle").value("Payroll"))
                .andExpect(jsonPath("$.groups[0].items[0].url").value("/payroll"))
                .andExpect(jsonPath("$.groups[0].items[0].score").isNumber())
                .andExpect(jsonPath("$.groups[0].items[0].matched[0]").value("gaji"))
                .andReturn().getResponse().getContentAsString();
        System.out.println("SEARCH-JSON " + body);
    }

    @Test
    @WithMockUser(username = "admin", authorities = {"TRANSACTION_CREATE"})
    @DisplayName("missing q returns quick actions")
    void missingQueryReturnsActions() throws Exception {
        mockMvc.perform(get("/search/palette"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].type").value("ACTION"))
                .andExpect(jsonPath("$.groups[0].items[0].url").value("/transactions/new"));
    }
}
