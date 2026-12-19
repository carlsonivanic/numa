package com.artivisi.accountingfinance.search;

import java.util.List;

/** JSON contract of GET /search/palette (SPEC section 2). */
public record SearchResponse(String query, List<Group> groups, long tookMs) {

    public record Group(String type, String label, List<Item> items) {
    }

    public record Item(String type, String id, String title, String subtitle, String url, double score,
                       List<String> matched) {
    }
}
