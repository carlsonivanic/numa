package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.entity.PayrollDetail;
import com.artivisi.accountingfinance.entity.PayrollRun;
import com.artivisi.accountingfinance.exception.ReportGenerationException;
import org.openpdf.text.Document;
import org.openpdf.text.DocumentException;
import org.openpdf.text.Element;
import org.openpdf.text.PageSize;
import org.openpdf.text.Paragraph;
import org.openpdf.text.pdf.PdfPTable;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormat;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import static com.artivisi.accountingfinance.service.PdfKit.BOLD;
import static com.artivisi.accountingfinance.service.PdfKit.NORMAL;
import static com.artivisi.accountingfinance.service.PdfKit.SMALL;
import static com.artivisi.accountingfinance.service.PdfKit.add;
import static com.artivisi.accountingfinance.service.PdfKit.addInfoRow;
import static com.artivisi.accountingfinance.service.PdfKit.addSectionTitle;
import static com.artivisi.accountingfinance.service.PdfKit.addSubtotalRow;
import static com.artivisi.accountingfinance.service.PdfKit.addTableCell;
import static com.artivisi.accountingfinance.service.PdfKit.addTableHeader;
import static com.artivisi.accountingfinance.service.PdfKit.addTotalRow;
import static com.artivisi.accountingfinance.service.PdfKit.npwp;
import static com.artivisi.accountingfinance.service.PdfKit.table;

@Service
@RequiredArgsConstructor
@Slf4j
public class PayrollReportService {

    private static final String TOTAL_LABEL = "TOTAL";
    private static final String TOTAL_POTONGAN = "Total Potongan";
    private static final String PPH_21 = "PPh 21";
    private static final String STATUS_PTKP = "Status PTKP";
    private static final String BPJS_KESEHATAN = "BPJS Kesehatan";
    private static final String NUMBER_PATTERN = "#,##0";
    private static final String PERIODE_PREFIX = "Periode ";
    private static final DecimalFormat NUMBER_FORMAT;
    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.of("id", "ID"));

    static {
        DecimalFormatSymbols symbols = new DecimalFormatSymbols(Locale.of("id", "ID"));
        symbols.setGroupingSeparator('.');
        symbols.setDecimalSeparator(',');
        NUMBER_FORMAT = new DecimalFormat(NUMBER_PATTERN, symbols);
    }

    private final PayrollService payrollService;
    private final Pph21CalculationService pph21CalculationService;
    private final PdfKit pdfKit;

    // ==================== PAYROLL SUMMARY REPORT ====================

    public byte[] exportPayrollSummaryToPdf(PayrollRun payrollRun, List<PayrollDetail> details) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = pdfKit.open(baos, PageSize.A4.rotate(), "REKAP GAJI KARYAWAN",
                    PERIODE_PREFIX + payrollRun.getPeriodDisplayName());

            // Summary section
            addSummarySection(document, payrollRun);

            // Detail table
            PdfPTable table = table(5, 20, 15, 12, 12, 12, 12, 12);

            addTableHeader(table, "No", "Nama Karyawan", "NIK", "Gaji Bruto", "BPJS Karyawan", PPH_21, TOTAL_POTONGAN, "Gaji Neto");

            int no = 1;
            for (PayrollDetail detail : details) {
                addTableCell(table, String.valueOf(no++), Element.ALIGN_CENTER);
                addTableCell(table, detail.getEmployeeName(), Element.ALIGN_LEFT);
                addTableCell(table, detail.getEmployeeId(), Element.ALIGN_LEFT);
                addTableCell(table, formatNumber(detail.getGrossSalary()), Element.ALIGN_RIGHT);
                addTableCell(table, formatNumber(detail.getTotalEmployeeBpjs()), Element.ALIGN_RIGHT);
                addTableCell(table, formatNumber(detail.getPph21()), Element.ALIGN_RIGHT);
                addTableCell(table, formatNumber(detail.getTotalDeductions()), Element.ALIGN_RIGHT);
                addTableCell(table, formatNumber(detail.getNetPay()), Element.ALIGN_RIGHT);
            }

            // Total row
            BigDecimal totalEmployeeBpjs = payrollService.getPayrollDetails(payrollRun.getId()).stream()
                    .map(PayrollDetail::getTotalEmployeeBpjs)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            addTotalRow(table, 3, TOTAL_LABEL, formatNumber(payrollRun.getTotalGross()), formatNumber(totalEmployeeBpjs),
                    formatNumber(payrollRun.getTotalPph21()), formatNumber(payrollRun.getTotalDeductions()),
                    formatNumber(payrollRun.getTotalNetPay()));

            add(document, table);
            document.close();

            return baos.toByteArray();
        } catch (DocumentException | IOException e) {
            log.error("Error generating Payroll Summary PDF", e);
            throw new ReportGenerationException("Failed to generate PDF: " + e.getMessage(), e);
        }
    }

    public byte[] exportPayrollSummaryToExcel(PayrollRun payrollRun, List<PayrollDetail> details) {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {

            Sheet sheet = workbook.createSheet("Rekap Gaji");
            int rowNum = 0;

            rowNum = addExcelHeader(workbook, sheet, rowNum, "REKAP GAJI KARYAWAN",
                    PERIODE_PREFIX + payrollRun.getPeriodDisplayName(), 8);

            // Summary
            rowNum = addExcelSummary(workbook, sheet, rowNum, payrollRun);
            rowNum++; // Empty row

            // Headers
            Row headerRow = sheet.createRow(rowNum++);
            CellStyle headerStyle = createHeaderStyle(workbook);
            String[] headers = {"No", "Nama Karyawan", "NIK", "Gaji Bruto", "BPJS Karyawan", PPH_21, TOTAL_POTONGAN, "Gaji Neto"};
            for (int i = 0; i < headers.length; i++) {
                createCell(headerRow, i, headers[i], headerStyle);
            }

            CellStyle textStyle = createTextStyle(workbook);
            CellStyle numberStyle = createNumberStyle(workbook);

            int no = 1;
            for (PayrollDetail detail : details) {
                Row row = sheet.createRow(rowNum++);
                createCell(row, 0, String.valueOf(no++), textStyle);
                createCell(row, 1, detail.getEmployeeName(), textStyle);
                createCell(row, 2, detail.getEmployeeId(), textStyle);
                createNumericCell(row, 3, detail.getGrossSalary(), numberStyle);
                createNumericCell(row, 4, detail.getTotalEmployeeBpjs(), numberStyle);
                createNumericCell(row, 5, detail.getPph21(), numberStyle);
                createNumericCell(row, 6, detail.getTotalDeductions(), numberStyle);
                createNumericCell(row, 7, detail.getNetPay(), numberStyle);
            }

            // Total row
            Row totalRow = sheet.createRow(rowNum);
            CellStyle totalStyle = createTotalStyle(workbook);
            createCell(totalRow, 0, "", totalStyle);
            createCell(totalRow, 1, TOTAL_LABEL, totalStyle);
            createCell(totalRow, 2, "", totalStyle);
            createNumericCell(totalRow, 3, payrollRun.getTotalGross(), totalStyle);

            BigDecimal totalEmployeeBpjs = details.stream()
                .map(PayrollDetail::getTotalEmployeeBpjs)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
            createNumericCell(totalRow, 4, totalEmployeeBpjs, totalStyle);
            createNumericCell(totalRow, 5, payrollRun.getTotalPph21(), totalStyle);
            createNumericCell(totalRow, 6, payrollRun.getTotalDeductions(), totalStyle);
            createNumericCell(totalRow, 7, payrollRun.getTotalNetPay(), totalStyle);

            autoSizeColumns(sheet, 8);
            workbook.write(baos);
            return baos.toByteArray();
        } catch (IOException e) {
            log.error("Error generating Payroll Summary Excel", e);
            throw new ReportGenerationException("Failed to generate Excel: " + e.getMessage(), e);
        }
    }

    // ==================== PPH 21 MONTHLY REPORT ====================

    public byte[] exportPph21ReportToPdf(PayrollRun payrollRun, List<PayrollDetail> details) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = pdfKit.open(baos, PageSize.A4, "LAPORAN PPh 21 BULANAN",
                    "Masa Pajak " + payrollRun.getPeriodDisplayName());

            PdfPTable table = table(5, 25, 20, 15, 15, 20);

            addTableHeader(table, "No", "Nama", "NPWP", "Penghasilan Bruto", PPH_21, STATUS_PTKP);

            int no = 1;
            for (PayrollDetail detail : details) {
                addTableCell(table, String.valueOf(no++), Element.ALIGN_CENTER);
                addTableCell(table, detail.getEmployeeName(), Element.ALIGN_LEFT);
                addTableCell(table, detail.getEmployee().getNpwp() != null ? detail.getEmployee().getNpwp() : "-", Element.ALIGN_LEFT);
                addTableCell(table, formatNumber(detail.getGrossSalary()), Element.ALIGN_RIGHT);
                addTableCell(table, formatNumber(detail.getPph21()), Element.ALIGN_RIGHT);
                addTableCell(table, detail.getEmployee().getPtkpStatus().name(), Element.ALIGN_CENTER);
            }

            addTotalRow(table, 3, TOTAL_LABEL, formatNumber(payrollRun.getTotalGross()),
                    formatNumber(payrollRun.getTotalPph21()), "");

            add(document, table);

            // Notes
            addSectionTitle(document, "Catatan");
            document.add(new Paragraph("- Laporan ini digunakan untuk pelaporan SPT Masa PPh 21", NORMAL));
            document.add(new Paragraph("- Setor PPh 21 paling lambat tanggal 10 bulan berikutnya", NORMAL));
            document.add(new Paragraph("- Lapor SPT Masa paling lambat tanggal 20 bulan berikutnya", NORMAL));

            document.close();

            return baos.toByteArray();
        } catch (DocumentException | IOException e) {
            log.error("Error generating PPh 21 Report PDF", e);
            throw new ReportGenerationException("Failed to generate PDF: " + e.getMessage(), e);
        }
    }

    public byte[] exportPph21ReportToExcel(PayrollRun payrollRun, List<PayrollDetail> details) {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {

            Sheet sheet = workbook.createSheet(PPH_21);
            int rowNum = 0;

            rowNum = addExcelHeader(workbook, sheet, rowNum, "LAPORAN PPh 21 BULANAN",
                    "Masa Pajak " + payrollRun.getPeriodDisplayName(), 6);

            Row headerRow = sheet.createRow(rowNum++);
            CellStyle headerStyle = createHeaderStyle(workbook);
            String[] headers = {"No", "Nama", "NPWP", "Penghasilan Bruto", PPH_21, STATUS_PTKP};
            for (int i = 0; i < headers.length; i++) {
                createCell(headerRow, i, headers[i], headerStyle);
            }

            CellStyle textStyle = createTextStyle(workbook);
            CellStyle numberStyle = createNumberStyle(workbook);

            int no = 1;
            for (PayrollDetail detail : details) {
                Row row = sheet.createRow(rowNum++);
                createCell(row, 0, String.valueOf(no++), textStyle);
                createCell(row, 1, detail.getEmployeeName(), textStyle);
                createCell(row, 2, detail.getEmployee().getNpwp() != null ? detail.getEmployee().getNpwp() : "-", textStyle);
                createNumericCell(row, 3, detail.getGrossSalary(), numberStyle);
                createNumericCell(row, 4, detail.getPph21(), numberStyle);
                createCell(row, 5, detail.getEmployee().getPtkpStatus().name(), textStyle);
            }

            Row totalRow = sheet.createRow(rowNum);
            CellStyle totalStyle = createTotalStyle(workbook);
            createCell(totalRow, 0, "", totalStyle);
            createCell(totalRow, 1, TOTAL_LABEL, totalStyle);
            createCell(totalRow, 2, "", totalStyle);
            createNumericCell(totalRow, 3, payrollRun.getTotalGross(), totalStyle);
            createNumericCell(totalRow, 4, payrollRun.getTotalPph21(), totalStyle);
            createCell(totalRow, 5, "", totalStyle);

            autoSizeColumns(sheet, 6);
            workbook.write(baos);
            return baos.toByteArray();
        } catch (IOException e) {
            log.error("Error generating PPh 21 Report Excel", e);
            throw new ReportGenerationException("Failed to generate Excel: " + e.getMessage(), e);
        }
    }

    // ==================== BPJS REPORT ====================

    public byte[] exportBpjsReportToPdf(PayrollRun payrollRun, List<PayrollDetail> details) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = pdfKit.open(baos, PageSize.A4.rotate(), "LAPORAN IURAN BPJS",
                    PERIODE_PREFIX + payrollRun.getPeriodDisplayName());

            // BPJS Kesehatan
            addSectionTitle(document, BPJS_KESEHATAN);
            PdfPTable kesTable = table(5, 30, 20, 20, 25);

            addTableHeader(kesTable, "No", "Nama", "Gaji", "Perusahaan (4%)", "Karyawan (1%)");

            int no = 1;
            BigDecimal totalKesCompany = BigDecimal.ZERO;
            BigDecimal totalKesEmployee = BigDecimal.ZERO;
            for (PayrollDetail detail : details) {
                addTableCell(kesTable, String.valueOf(no++), Element.ALIGN_CENTER);
                addTableCell(kesTable, detail.getEmployeeName(), Element.ALIGN_LEFT);
                addTableCell(kesTable, formatNumber(detail.getBpjsBase()), Element.ALIGN_RIGHT);
                addTableCell(kesTable, formatNumber(detail.getBpjsKesCompany()), Element.ALIGN_RIGHT);
                addTableCell(kesTable, formatNumber(detail.getBpjsKesEmployee()), Element.ALIGN_RIGHT);
                totalKesCompany = totalKesCompany.add(detail.getBpjsKesCompany());
                totalKesEmployee = totalKesEmployee.add(detail.getBpjsKesEmployee());
            }

            addTotalRow(kesTable, 3, TOTAL_LABEL, formatNumber(totalKesCompany), formatNumber(totalKesEmployee));
            add(document, kesTable);

            // BPJS Ketenagakerjaan
            addSectionTitle(document, "BPJS Ketenagakerjaan");
            PdfPTable tkTable = table(5, 18, 12, 10, 10, 10, 10, 10, 10);

            addTableHeader(tkTable, "No", "Nama", "Gaji", "JKK", "JKM", "JHT (P)", "JHT (K)", "JP (P)", "JP (K)");

            no = 1;
            BigDecimal totalJkk = BigDecimal.ZERO;
            BigDecimal totalJkm = BigDecimal.ZERO;
            BigDecimal totalJhtC = BigDecimal.ZERO;
            BigDecimal totalJhtE = BigDecimal.ZERO;
            BigDecimal totalJpC = BigDecimal.ZERO;
            BigDecimal totalJpE = BigDecimal.ZERO;

            for (PayrollDetail detail : details) {
                addTableCell(tkTable, String.valueOf(no++), Element.ALIGN_CENTER);
                addTableCell(tkTable, detail.getEmployeeName(), Element.ALIGN_LEFT);
                addTableCell(tkTable, formatNumber(detail.getBpjsBase()), Element.ALIGN_RIGHT);
                addTableCell(tkTable, formatNumber(detail.getBpjsJkk()), Element.ALIGN_RIGHT);
                addTableCell(tkTable, formatNumber(detail.getBpjsJkm()), Element.ALIGN_RIGHT);
                addTableCell(tkTable, formatNumber(detail.getBpjsJhtCompany()), Element.ALIGN_RIGHT);
                addTableCell(tkTable, formatNumber(detail.getBpjsJhtEmployee()), Element.ALIGN_RIGHT);
                addTableCell(tkTable, formatNumber(detail.getBpjsJpCompany()), Element.ALIGN_RIGHT);
                addTableCell(tkTable, formatNumber(detail.getBpjsJpEmployee()), Element.ALIGN_RIGHT);

                totalJkk = totalJkk.add(detail.getBpjsJkk());
                totalJkm = totalJkm.add(detail.getBpjsJkm());
                totalJhtC = totalJhtC.add(detail.getBpjsJhtCompany());
                totalJhtE = totalJhtE.add(detail.getBpjsJhtEmployee());
                totalJpC = totalJpC.add(detail.getBpjsJpCompany());
                totalJpE = totalJpE.add(detail.getBpjsJpEmployee());
            }

            addTotalRow(tkTable, 3, TOTAL_LABEL, formatNumber(totalJkk), formatNumber(totalJkm),
                    formatNumber(totalJhtC), formatNumber(totalJhtE), formatNumber(totalJpC), formatNumber(totalJpE));
            add(document, tkTable);

            // Summary
            BigDecimal totalCompany = totalKesCompany.add(totalJkk).add(totalJkm).add(totalJhtC).add(totalJpC);
            BigDecimal totalEmployee = totalKesEmployee.add(totalJhtE).add(totalJpE);

            addSectionTitle(document, "Ringkasan");
            document.add(new Paragraph("Total Iuran Perusahaan: Rp " + formatNumber(totalCompany), NORMAL));
            document.add(new Paragraph("Total Iuran Karyawan: Rp " + formatNumber(totalEmployee), NORMAL));
            document.add(new Paragraph("Total Setoran BPJS: Rp " + formatNumber(totalCompany.add(totalEmployee)), BOLD));

            document.close();

            return baos.toByteArray();
        } catch (DocumentException | IOException e) {
            log.error("Error generating BPJS Report PDF", e);
            throw new ReportGenerationException("Failed to generate PDF: " + e.getMessage(), e);
        }
    }

    public byte[] exportBpjsReportToExcel(PayrollRun payrollRun, List<PayrollDetail> details) {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {

            // BPJS Kesehatan Sheet
            Sheet kesSheet = workbook.createSheet(BPJS_KESEHATAN);
            int rowNum = 0;
            rowNum = addExcelHeader(workbook, kesSheet, rowNum, "BPJS KESEHATAN",
                    PERIODE_PREFIX + payrollRun.getPeriodDisplayName(), 5);

            Row kesHeaderRow = kesSheet.createRow(rowNum++);
            CellStyle headerStyle = createHeaderStyle(workbook);
            String[] kesHeaders = {"No", "Nama", "Gaji", "Perusahaan (4%)", "Karyawan (1%)"};
            for (int i = 0; i < kesHeaders.length; i++) {
                createCell(kesHeaderRow, i, kesHeaders[i], headerStyle);
            }

            CellStyle textStyle = createTextStyle(workbook);
            CellStyle numberStyle = createNumberStyle(workbook);

            int no = 1;
            BigDecimal totalKesCompany = BigDecimal.ZERO;
            BigDecimal totalKesEmployee = BigDecimal.ZERO;
            for (PayrollDetail detail : details) {
                Row row = kesSheet.createRow(rowNum++);
                createCell(row, 0, String.valueOf(no++), textStyle);
                createCell(row, 1, detail.getEmployeeName(), textStyle);
                createNumericCell(row, 2, detail.getBpjsBase(), numberStyle);
                createNumericCell(row, 3, detail.getBpjsKesCompany(), numberStyle);
                createNumericCell(row, 4, detail.getBpjsKesEmployee(), numberStyle);
                totalKesCompany = totalKesCompany.add(detail.getBpjsKesCompany());
                totalKesEmployee = totalKesEmployee.add(detail.getBpjsKesEmployee());
            }

            Row kesTotalRow = kesSheet.createRow(rowNum);
            CellStyle totalStyle = createTotalStyle(workbook);
            createCell(kesTotalRow, 0, "", totalStyle);
            createCell(kesTotalRow, 1, TOTAL_LABEL, totalStyle);
            createCell(kesTotalRow, 2, "", totalStyle);
            createNumericCell(kesTotalRow, 3, totalKesCompany, totalStyle);
            createNumericCell(kesTotalRow, 4, totalKesEmployee, totalStyle);
            autoSizeColumns(kesSheet, 5);

            // BPJS Ketenagakerjaan Sheet
            Sheet tkSheet = workbook.createSheet("BPJS Ketenagakerjaan");
            rowNum = 0;
            rowNum = addExcelHeader(workbook, tkSheet, rowNum, "BPJS KETENAGAKERJAAN",
                    PERIODE_PREFIX + payrollRun.getPeriodDisplayName(), 9);

            Row tkHeaderRow = tkSheet.createRow(rowNum++);
            String[] tkHeaders = {"No", "Nama", "Gaji", "JKK", "JKM", "JHT (P)", "JHT (K)", "JP (P)", "JP (K)"};
            for (int i = 0; i < tkHeaders.length; i++) {
                createCell(tkHeaderRow, i, tkHeaders[i], headerStyle);
            }

            no = 1;
            BigDecimal totalJkk = BigDecimal.ZERO;
            BigDecimal totalJkm = BigDecimal.ZERO;
            BigDecimal totalJhtC = BigDecimal.ZERO;
            BigDecimal totalJhtE = BigDecimal.ZERO;
            BigDecimal totalJpC = BigDecimal.ZERO;
            BigDecimal totalJpE = BigDecimal.ZERO;

            for (PayrollDetail detail : details) {
                Row row = tkSheet.createRow(rowNum++);
                createCell(row, 0, String.valueOf(no++), textStyle);
                createCell(row, 1, detail.getEmployeeName(), textStyle);
                createNumericCell(row, 2, detail.getBpjsBase(), numberStyle);
                createNumericCell(row, 3, detail.getBpjsJkk(), numberStyle);
                createNumericCell(row, 4, detail.getBpjsJkm(), numberStyle);
                createNumericCell(row, 5, detail.getBpjsJhtCompany(), numberStyle);
                createNumericCell(row, 6, detail.getBpjsJhtEmployee(), numberStyle);
                createNumericCell(row, 7, detail.getBpjsJpCompany(), numberStyle);
                createNumericCell(row, 8, detail.getBpjsJpEmployee(), numberStyle);

                totalJkk = totalJkk.add(detail.getBpjsJkk());
                totalJkm = totalJkm.add(detail.getBpjsJkm());
                totalJhtC = totalJhtC.add(detail.getBpjsJhtCompany());
                totalJhtE = totalJhtE.add(detail.getBpjsJhtEmployee());
                totalJpC = totalJpC.add(detail.getBpjsJpCompany());
                totalJpE = totalJpE.add(detail.getBpjsJpEmployee());
            }

            Row tkTotalRow = tkSheet.createRow(rowNum);
            createCell(tkTotalRow, 0, "", totalStyle);
            createCell(tkTotalRow, 1, TOTAL_LABEL, totalStyle);
            createCell(tkTotalRow, 2, "", totalStyle);
            createNumericCell(tkTotalRow, 3, totalJkk, totalStyle);
            createNumericCell(tkTotalRow, 4, totalJkm, totalStyle);
            createNumericCell(tkTotalRow, 5, totalJhtC, totalStyle);
            createNumericCell(tkTotalRow, 6, totalJhtE, totalStyle);
            createNumericCell(tkTotalRow, 7, totalJpC, totalStyle);
            createNumericCell(tkTotalRow, 8, totalJpE, totalStyle);
            autoSizeColumns(tkSheet, 9);

            workbook.write(baos);
            return baos.toByteArray();
        } catch (IOException e) {
            log.error("Error generating BPJS Report Excel", e);
            throw new ReportGenerationException("Failed to generate Excel: " + e.getMessage(), e);
        }
    }

    // ==================== PAYSLIP ====================

    public byte[] generatePayslipPdf(PayrollRun payrollRun, PayrollDetail detail) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = pdfKit.open(baos, PageSize.A5, "SLIP GAJI",
                    PERIODE_PREFIX + payrollRun.getPeriodDisplayName());

            // Employee info
            PdfPTable infoTable = table(30, 70);

            addInfoRow(infoTable, "NIK", detail.getEmployeeId());
            addInfoRow(infoTable, "Nama", detail.getEmployeeName());
            addInfoRow(infoTable, STATUS_PTKP, detail.getEmployee().getPtkpStatus().name());
            add(document, infoTable);

            // Earnings
            addSectionTitle(document, "PENDAPATAN");
            PdfPTable earningsTable = table(60, 40);

            addPayslipRow(earningsTable, "Gaji Pokok", detail.getBaseSalary());
            BigDecimal allowances = detail.getFixedAllowances().add(detail.getVariableAllowances());
            if (allowances.signum() != 0) {
                addPayslipRow(earningsTable, "Tunjangan", allowances);
            }
            if (detail.getBonus().signum() != 0) {
                addPayslipRow(earningsTable, "Bonus", detail.getBonus());
            }
            if (detail.getThr().signum() != 0) {
                addPayslipRow(earningsTable, "THR", detail.getThr());
            }
            addSubtotalRow(earningsTable, "Total Pendapatan", "Rp " + formatNumber(detail.getGrossSalary()));
            if (detail.getBenefitInKind().signum() != 0) {
                addPayslipRow(earningsTable, "Natura (dasar PPh 21, tidak dibayar tunai)", detail.getBenefitInKind());
            }
            add(document, earningsTable);

            // Deductions
            addSectionTitle(document, "POTONGAN");
            PdfPTable deductionsTable = table(60, 40);

            addPayslipRow(deductionsTable, BPJS_KESEHATAN, detail.getBpjsKesEmployee());
            addPayslipRow(deductionsTable, "BPJS JHT", detail.getBpjsJhtEmployee());
            addPayslipRow(deductionsTable, "BPJS JP", detail.getBpjsJpEmployee());
            addPayslipRow(deductionsTable, PPH_21, detail.getPph21());
            if (detail.getOtherDeductions().signum() != 0) {
                addPayslipRow(deductionsTable, "Potongan Lain", detail.getOtherDeductions());
            }
            addSubtotalRow(deductionsTable, TOTAL_POTONGAN, "Rp " + formatNumber(detail.getTotalDeductions()));
            add(document, deductionsTable);

            PdfPTable netTable = table(60, 40);
            netTable.setSpacingBefore(12);
            addTotalRow(netTable, 1, "GAJI BERSIH", "Rp " + formatNumber(detail.getNetPay()));
            add(document, netTable);

            Paragraph footer = new Paragraph("Dokumen ini dibuat secara otomatis oleh sistem.", SMALL);
            footer.setSpacingBefore(10);
            document.add(footer);

            document.close();

            return baos.toByteArray();
        } catch (DocumentException | IOException e) {
            log.error("Error generating Payslip PDF for employee: {}", detail.getEmployeeId(), e);
            throw new ReportGenerationException("Failed to generate PDF: " + e.getMessage(), e);
        }
    }

    // ==================== BUKTI POTONG 1721-A1 ====================

    public byte[] generateBuktiPotong1721A1(PayrollService.YearlyPayrollSummary summary) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = pdfKit.open(baos, PageSize.A4, "BUKTI POTONG PPh 21 (1721-A1)",
                    "Tahun Kalender " + summary.year());

            var employee = summary.employee();
            var company = pdfKit.company();

            document.add(new Paragraph("Bukti pemotongan Pajak Penghasilan Pasal 21 bagi pegawai tetap atau penerima pensiun "
                    + "atau tunjangan hari tua/jaminan hari tua berkala.", SMALL));

            // Section A - Pemotong Pajak
            addSectionTitle(document, "A. IDENTITAS PEMOTONG PAJAK");
            PdfPTable companyTable = table(30, 70);

            addInfoRow(companyTable, "1. NPWP", textOrDash(npwp(company)));
            addInfoRow(companyTable, "2. Nama", company.getCompanyName());
            addInfoRow(companyTable, "3. Alamat", textOrDash(company.getCompanyAddress()));
            add(document, companyTable);

            // Section B - Penerima Penghasilan
            addSectionTitle(document, "B. IDENTITAS PENERIMA PENGHASILAN");
            PdfPTable employeeTable = table(30, 70);

            addInfoRow(employeeTable, "4. NPWP", employee.getNpwp() != null ? employee.getNpwp() : "-");
            addInfoRow(employeeTable, "5. NIK", employee.getEmployeeId());
            addInfoRow(employeeTable, "6. Nama", employee.getName());
            addInfoRow(employeeTable, "7. Status/Jumlah Tanggungan", employee.getPtkpStatus().name());
            addInfoRow(employeeTable, "8. Kode Negara Domisili", "IDN");
            add(document, employeeTable);

            // Section C - Rincian Penghasilan
            addSectionTitle(document, "C. RINCIAN PENGHASILAN DAN PENGHITUNGAN PPh PASAL 21");
            PdfPTable incomeTable = table(60, 40);

            var annual = pph21CalculationService.calculateAnnualTax(
                    summary.getTotalBruto(), summary.totalPensionContributions(), employee.getPtkpStatus());
            var biayaJabatan = annual.biayaJabatan();
            var penghasilanNeto = annual.annualNeto();
            var ptkp = annual.ptkpAmount();
            var pkp = annual.pkp();

            addIncomeRow(incomeTable, "8a. Gaji dan Tunjangan", "Rp " + formatNumber(summary.getTotalSalary()));
            addIncomeRow(incomeTable, "8b. Natura dan Kenikmatan", "Rp " + formatNumber(summary.totalBenefitInKind()));
            addIncomeRow(incomeTable, "8c. Tantiem, Bonus, Gratifikasi, Jasa Produksi dan THR", "Rp " + formatNumber(summary.totalBonusAndThr()));
            addIncomeRow(incomeTable, "9. Penghasilan Bruto (8a + 8b + 8c)", "Rp " + formatNumber(summary.getTotalBruto()));
            addIncomeRow(incomeTable, "10. Biaya Jabatan (5% maks Rp 6.000.000)", "Rp " + formatNumber(biayaJabatan));
            addIncomeRow(incomeTable, "11. Iuran Pensiun/JHT/JP yang dibayar karyawan", "Rp " + formatNumber(summary.totalPensionContributions()));
            addIncomeRow(incomeTable, "12. Penghasilan Neto (9 - 10 - 11)", "Rp " + formatNumber(penghasilanNeto));
            addIncomeRow(incomeTable, "13. PTKP", "Rp " + formatNumber(ptkp));
            addIncomeRow(incomeTable, "14. Penghasilan Kena Pajak (12 - 13)", "Rp " + formatNumber(pkp));
            addIncomeRow(incomeTable, "15. PPh Pasal 21 Terutang", "Rp " + formatNumber(annual.annualTax()));
            add(document, incomeTable);

            PdfPTable summaryTable = table(60, 40);
            summaryTable.setSpacingBefore(10);
            addTotalRow(summaryTable, 1, "16. PPh PASAL 21 YANG TELAH DIPOTONG", "Rp " + formatNumber(summary.totalPph21()));
            add(document, summaryTable);

            if (summary.unprocessedBenefitInKind().signum() > 0) {
                Paragraph warning = new Paragraph("PERHATIAN: natura Rp " + formatNumber(summary.unprocessedBenefitInKind())
                        + " belum masuk payroll yang diposting. Nilai ini belum dihitung pada bukti potong ini.", BOLD);
                warning.setSpacingBefore(10);
                document.add(warning);
            }

            Paragraph footer = new Paragraph("Dokumen ini dibuat secara otomatis oleh sistem, "
                    + "untuk keperluan pelaporan SPT Tahunan PPh Orang Pribadi.", SMALL);
            footer.setSpacingBefore(12);
            document.add(footer);

            document.close();

            return baos.toByteArray();
        } catch (DocumentException | IOException e) {
            log.error("Error generating 1721-A1 for employee: {}", summary.employee().getEmployeeId(), e);
            throw new ReportGenerationException("Failed to generate PDF: " + e.getMessage(), e);
        }
    }

    private void addIncomeRow(PdfPTable table, String label, String value) {
        addTableCell(table, label, Element.ALIGN_LEFT);
        addTableCell(table, value, Element.ALIGN_RIGHT);
    }

    // ==================== HELPER METHODS ====================

    private static String textOrDash(String value) {
        return value == null || value.isBlank() ? "-" : value;
    }

    private String formatNumber(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) == 0) {
            return "-";
        }
        return NUMBER_FORMAT.format(value);
    }

    private void addSummarySection(Document document, PayrollRun payrollRun) {
        PdfPTable summary = table(15, 10, 12, 13, 14, 13, 11, 12);
        summary.setSpacingAfter(8);
        addInfoRow(summary, "Jumlah Karyawan", String.valueOf(payrollRun.getEmployeeCount()));
        addInfoRow(summary, "Total Bruto", "Rp " + formatNumber(payrollRun.getTotalGross()));
        addInfoRow(summary, TOTAL_POTONGAN, "Rp " + formatNumber(payrollRun.getTotalDeductions()));
        addInfoRow(summary, "Total Neto", "Rp " + formatNumber(payrollRun.getTotalNetPay()));
        add(document, summary);
    }

    private void addPayslipRow(PdfPTable table, String label, BigDecimal value) {
        addIncomeRow(table, label, "Rp " + formatNumber(value));
    }

    // Excel Helpers
    private int addExcelHeader(Workbook workbook, Sheet sheet, int startRow, String title, String period, int columns) {
        CellStyle titleStyle = workbook.createCellStyle();
        org.apache.poi.ss.usermodel.Font titleFont = workbook.createFont();
        titleFont.setBold(true);
        titleFont.setFontHeightInPoints((short) 14);
        titleStyle.setFont(titleFont);
        titleStyle.setAlignment(HorizontalAlignment.CENTER);

        Row companyRow = sheet.createRow(startRow++);
        Cell companyCell = companyRow.createCell(0);
        companyCell.setCellValue(pdfKit.companyName());
        companyCell.setCellStyle(titleStyle);
        sheet.addMergedRegion(new CellRangeAddress(startRow - 1, startRow - 1, 0, columns - 1));

        Row titleRow = sheet.createRow(startRow++);
        Cell titleCell = titleRow.createCell(0);
        titleCell.setCellValue(title);
        titleCell.setCellStyle(titleStyle);
        sheet.addMergedRegion(new CellRangeAddress(startRow - 1, startRow - 1, 0, columns - 1));

        CellStyle subtitleStyle = workbook.createCellStyle();
        subtitleStyle.setAlignment(HorizontalAlignment.CENTER);
        Row periodRow = sheet.createRow(startRow++);
        Cell periodCell = periodRow.createCell(0);
        periodCell.setCellValue(period);
        periodCell.setCellStyle(subtitleStyle);
        sheet.addMergedRegion(new CellRangeAddress(startRow - 1, startRow - 1, 0, columns - 1));

        startRow++; // Empty row
        return startRow;
    }

    private int addExcelSummary(Workbook workbook, Sheet sheet, int startRow, PayrollRun payrollRun) {
        CellStyle textStyle = createTextStyle(workbook);

        Row countRow = sheet.createRow(startRow++);
        createCell(countRow, 0, "Jumlah Karyawan: " + payrollRun.getEmployeeCount(), textStyle);

        Row grossRow = sheet.createRow(startRow++);
        createCell(grossRow, 0, "Total Bruto: Rp " + formatNumber(payrollRun.getTotalGross()), textStyle);

        Row dedRow = sheet.createRow(startRow++);
        createCell(dedRow, 0, TOTAL_POTONGAN + ": Rp " + formatNumber(payrollRun.getTotalDeductions()), textStyle);

        Row netRow = sheet.createRow(startRow++);
        createCell(netRow, 0, "Total Neto: Rp " + formatNumber(payrollRun.getTotalNetPay()), textStyle);

        return startRow;
    }

    private CellStyle createHeaderStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        org.apache.poi.ss.usermodel.Font font = workbook.createFont();
        font.setBold(true);
        style.setFont(font);
        style.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        style.setAlignment(HorizontalAlignment.CENTER);
        return style;
    }

    private CellStyle createTextStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        return style;
    }

    private CellStyle createNumberStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        style.setAlignment(HorizontalAlignment.RIGHT);
        DataFormat format = workbook.createDataFormat();
        style.setDataFormat(format.getFormat(NUMBER_PATTERN));
        return style;
    }

    private CellStyle createTotalStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        org.apache.poi.ss.usermodel.Font font = workbook.createFont();
        font.setBold(true);
        style.setFont(font);
        style.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        DataFormat format = workbook.createDataFormat();
        style.setDataFormat(format.getFormat(NUMBER_PATTERN));
        return style;
    }

    private void createCell(Row row, int column, String value, CellStyle style) {
        Cell cell = row.createCell(column);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private void createNumericCell(Row row, int column, BigDecimal value, CellStyle style) {
        Cell cell = row.createCell(column);
        if (value != null && value.compareTo(BigDecimal.ZERO) != 0) {
            cell.setCellValue(value.doubleValue());
        }
        cell.setCellStyle(style);
    }

    private void autoSizeColumns(Sheet sheet, int columnCount) {
        for (int i = 0; i < columnCount; i++) {
            sheet.autoSizeColumn(i);
        }
    }
}
