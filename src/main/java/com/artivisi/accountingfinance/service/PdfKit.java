package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.entity.CompanyConfig;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.openpdf.text.Document;
import org.openpdf.text.Element;
import org.openpdf.text.Font;
import org.openpdf.text.Image;
import org.openpdf.text.Paragraph;
import org.openpdf.text.Phrase;
import org.openpdf.text.Rectangle;
import org.openpdf.text.pdf.BaseFont;
import org.openpdf.text.pdf.PdfContentByte;
import org.openpdf.text.pdf.PdfPCell;
import org.openpdf.text.pdf.PdfPTable;
import org.openpdf.text.pdf.PdfPageEventHelper;
import org.openpdf.text.pdf.PdfTemplate;
import org.openpdf.text.pdf.PdfWriter;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.awt.Color;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** The one look of every generated PDF: letterhead from the company settings, tables, totals and page numbers. */
@Component
@RequiredArgsConstructor
@Slf4j
class PdfKit {

    private static final Color BRAND = new Color(0x0B, 0x5F, 0x6B);
    private static final Color INK = new Color(0x15, 0x21, 0x1F);
    private static final Color MUTED = new Color(0x5C, 0x6B, 0x68);
    private static final Color LINE = new Color(0xDD, 0xE2, 0xE0);
    private static final Color HEAD = new Color(0xEC, 0xF3, 0xF3);

    static final Font NORMAL = new Font(Font.HELVETICA, 8.5f, Font.NORMAL, INK);
    static final Font BOLD = new Font(Font.HELVETICA, 8.5f, Font.BOLD, INK);
    static final Font SMALL = new Font(Font.HELVETICA, 7.5f, Font.NORMAL, MUTED);
    private static final Font COMPANY = new Font(Font.HELVETICA, 12, Font.BOLD, INK);
    private static final Font TITLE = new Font(Font.HELVETICA, 12, Font.BOLD, BRAND);
    private static final Font SECTION = new Font(Font.HELVETICA, 8.5f, Font.BOLD, BRAND);
    private static final Font COLUMN = new Font(Font.HELVETICA, 7.5f, Font.BOLD, MUTED);

    private static final float MARGIN = 36;
    private static final float FOOTER_SIZE = 7;
    private static final float LOGO_WIDTH = 110;
    private static final float LOGO_HEIGHT = 32;

    private final CompanyConfigService companyConfigService;
    private final DocumentStorageService documentStorageService;

    String companyName() {
        return companyConfigService.getConfig().getCompanyName();
    }

    /** Opens a document that starts with the letterhead. */
    Document open(OutputStream out, Rectangle pageSize, String title, String period) {
        Document document = new Document(pageSize, MARGIN, MARGIN, MARGIN, MARGIN + 8);
        PdfWriter writer = PdfWriter.getInstance(document, out);
        writer.setPageEvent(new Footer(companyName()));
        document.open();
        addLetterhead(document, title, period);
        return document;
    }

    void addLetterhead(Document document, String title, String period) {
        CompanyConfig company = companyConfigService.getConfig();
        Image logo = logo(company);

        PdfPTable table = new PdfPTable(logo == null ? 2 : 3);
        table.setWidthPercentage(100);
        float logoWidth = logo == null ? 0 : logo.getScaledWidth() + 12;
        float rest = document.right() - document.left() - logoWidth;
        table.setWidths(logo == null ? new float[]{55, 45} : new float[]{logoWidth, rest * 0.55f, rest * 0.45f});
        table.setSpacingAfter(10);
        if (logo != null) {
            table.addCell(letterheadCell(new PdfPCell(logo), Element.ALIGN_LEFT));
        }

        Paragraph identity = new Paragraph(13, company.getCompanyName(), COMPANY);
        PdfPCell left = new PdfPCell();
        left.addElement(identity);
        for (String line : new String[]{company.getCompanyAddress(), contactLine(company)}) {
            if (StringUtils.hasText(line)) {
                left.addElement(new Paragraph(10, line, SMALL));
            }
        }
        table.addCell(letterheadCell(left, Element.ALIGN_LEFT));

        PdfPCell right = new PdfPCell();
        for (Paragraph line : new Paragraph[]{new Paragraph(13, title, TITLE), new Paragraph(12, period, NORMAL)}) {
            line.setAlignment(Element.ALIGN_RIGHT);
            right.addElement(line);
        }
        table.addCell(letterheadCell(right, Element.ALIGN_RIGHT));
        document.add(table);
    }

    private static PdfPCell letterheadCell(PdfPCell cell, int alignment) {
        cell.setBorder(Rectangle.BOTTOM);
        cell.setBorderWidth(1.2f);
        cell.setBorderColor(BRAND);
        cell.setPadding(0);
        cell.setPaddingBottom(8);
        cell.setHorizontalAlignment(alignment);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        return cell;
    }

    private static String contactLine(CompanyConfig company) {
        StringBuilder line = new StringBuilder();
        String npwp = npwp(company);
        for (String part : new String[]{StringUtils.hasText(npwp) ? "NPWP " + npwp : null,
                company.getCompanyPhone(), company.getCompanyEmail()}) {
            if (StringUtils.hasText(part)) {
                line.append(line.isEmpty() ? "" : "  |  ").append(part);
            }
        }
        return line.toString();
    }

    static String npwp(CompanyConfig company) {
        return StringUtils.hasText(company.getTaxId()) ? company.getTaxId() : company.getNpwp();
    }

    CompanyConfig company() {
        return companyConfigService.getConfig();
    }

    /** A logo that is missing or in a format OpenPDF cannot read (WebP) must not block the report. */
    private Image logo(CompanyConfig company) {
        if (!StringUtils.hasText(company.getCompanyLogoPath())) {
            return null;
        }
        try (InputStream in = documentStorageService.loadAsResource(company.getCompanyLogoPath()).getInputStream()) {
            Image image = Image.getInstance(in.readAllBytes());
            image.scaleToFit(LOGO_WIDTH, LOGO_HEIGHT);
            return image;
        } catch (IOException | RuntimeException e) {
            log.warn("Company logo left out of the PDF: {}", e.getMessage());
            return null;
        }
    }

    // ==================== TABLES ====================

    static PdfPTable table(float... widths) {
        PdfPTable table = new PdfPTable(widths.length);
        table.setWidthPercentage(100);
        table.setWidths(widths);
        return table;
    }

    /** Column titles, repeated on every page. {@link #add} lines them up with their columns. */
    static void addTableHeader(PdfPTable table, String... headers) {
        for (String header : headers) {
            PdfPCell cell = cell(header, COLUMN, Element.ALIGN_LEFT);
            cell.setBackgroundColor(HEAD);
            cell.setBorderColor(BRAND);
            cell.setBorderWidth(0.8f);
            cell.setVerticalAlignment(Element.ALIGN_BOTTOM);
            table.addCell(cell);
        }
        table.setHeaderRows(1);
    }

    static void add(Document document, PdfPTable table) {
        if (table.getHeaderRows() == 1 && table.size() > 1) {
            PdfPCell[] headers = table.getRow(0).getCells();
            PdfPCell[] values = table.getRow(1).getCells();
            for (int i = 0; i < headers.length; i++) {
                if (values[i] != null) {
                    headers[i].setHorizontalAlignment(values[i].getHorizontalAlignment());
                }
            }
        }
        document.add(table);
    }

    static void addTableCell(PdfPTable table, String text, int alignment) {
        table.addCell(cell(text, NORMAL, alignment));
    }

    static void addSectionHeader(PdfPTable table, String title) {
        PdfPCell cell = cell(title, SECTION, Element.ALIGN_LEFT);
        cell.setColspan(table.getNumberOfColumns());
        cell.setPaddingTop(9);
        cell.setBorderColor(BRAND);
        table.addCell(cell);
    }

    static void addSubtotalRow(PdfPTable table, String label, String value) {
        table.addCell(cell(label, BOLD, Element.ALIGN_LEFT));
        table.addCell(cell(value, BOLD, Element.ALIGN_RIGHT));
    }

    static void addTotalRow(PdfPTable table, int labelColspan, String label, String... values) {
        PdfPCell labelCell = totalCell(label, Element.ALIGN_LEFT);
        labelCell.setColspan(labelColspan);
        table.addCell(labelCell);
        for (String value : values) {
            table.addCell(totalCell(value, Element.ALIGN_RIGHT));
        }
    }

    static void addInfoRow(PdfPTable table, String label, String value) {
        for (Phrase text : new Phrase[]{new Phrase(label, SMALL), new Phrase(value, NORMAL)}) {
            PdfPCell cell = new PdfPCell(text);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(2);
            cell.setPaddingLeft(0);
            table.addCell(cell);
        }
    }

    static void addSectionTitle(Document document, String title) {
        Paragraph paragraph = new Paragraph(title, SECTION);
        paragraph.setSpacingBefore(10);
        paragraph.setSpacingAfter(4);
        document.add(paragraph);
    }

    private static PdfPCell totalCell(String text, int alignment) {
        PdfPCell cell = cell(text, BOLD, alignment);
        cell.setBorder(Rectangle.TOP);
        cell.setBorderWidth(1.2f);
        cell.setBorderColor(BRAND);
        cell.setBackgroundColor(HEAD);
        cell.setPaddingTop(5);
        cell.setPaddingBottom(6);
        return cell;
    }

    private static PdfPCell cell(String text, Font font, int alignment) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBorder(Rectangle.BOTTOM);
        cell.setBorderWidth(0.5f);
        cell.setBorderColor(LINE);
        cell.setPadding(4);
        cell.setPaddingTop(2.5f);
        cell.setPaddingBottom(4.5f);
        cell.setHorizontalAlignment(alignment);
        return cell;
    }

    /** Company and print date on the left, "Halaman x / y" on the right. The total is known when the document closes. */
    private static final class Footer extends PdfPageEventHelper {

        private final String text;
        private final BaseFont font = SMALL.getCalculatedBaseFont(false);
        private PdfTemplate total;

        private Footer(String companyName) {
            this.text = companyName + "  |  Dicetak "
                    + LocalDate.now(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        }

        @Override
        public void onOpenDocument(PdfWriter writer, Document document) {
            total = writer.getDirectContent().createTemplate(30, 12);
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte canvas = writer.getDirectContent();
            float y = document.bottom() - 16;
            String page = "Halaman " + writer.getPageNumber() + " / ";
            float totalWidth = font.getWidthPoint("00", FOOTER_SIZE);
            canvas.saveState();
            canvas.setColorFill(MUTED);
            canvas.beginText();
            canvas.setFontAndSize(font, FOOTER_SIZE);
            canvas.showTextAligned(Element.ALIGN_LEFT, text, document.left(), y, 0);
            canvas.showTextAligned(Element.ALIGN_RIGHT, page, document.right() - totalWidth, y, 0);
            canvas.endText();
            canvas.addTemplate(total, document.right() - totalWidth, y);
            canvas.restoreState();
        }

        @Override
        public void onCloseDocument(PdfWriter writer, Document document) {
            total.beginText();
            total.setColorFill(MUTED);
            total.setFontAndSize(font, FOOTER_SIZE);
            total.showText(String.valueOf(writer.getPageNumber() - 1));
            total.endText();
        }
    }
}
