package com.artivisi.accountingfinance.service.numa;

import java.util.List;

public record NumaPage<T>(List<T> items, int page, int size, long total) {}
