// Fox Motor Spares — branded PDF export (client-side, offline).
// Mirrors the native app's PdfGenerator.kt layout using the vendored jsPDF
// library (docs/js/vendor/jspdf.umd.min.js). Runs entirely on-device; no
// network request is made and the PDF is saved straight to the browser's
// downloads, so it works fully offline once the app shell is cached.
(function () {
  const PAGE_WIDTH = 595; // A4 @ 72dpi, matches the native app's PdfDocument
  const PAGE_HEIGHT = 842;
  const MARGIN = 40;

  const BRAND_ORANGE = [0xee, 0x5d, 0x03];
  const BRAND_BLACK = [0x0d, 0x0d, 0x0d];
  const BRAND_SILVER = [0x86, 0x86, 0x86];
  const LIGHT_GRAY = [0xf2, 0xf2, 0xf2];
  const DIVIDER = [0xe0, 0xe0, 0xe0];
  const WHITE = [0xff, 0xff, 0xff];

  // Loads the logo to embed (a custom one from Settings, or the bundled
  // default) and draws it onto an offscreen canvas — flattened onto a white
  // background (the source may have transparency) and capped to a sane
  // width, so a large photo uploaded as a "logo" doesn't bloat the PDF the
  // way embedding it at full resolution would. Reloaded fresh each call
  // (not cached) since the logo can change in Settings between exports.
  function loadLogoAsset(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 500;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ canvas, width: w, height: h });
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // Keeps a name usable as a filename across Windows/Mac/Linux/Android by
  // stripping characters those filesystems reject, and collapsing whitespace.
  function sanitizeForFilename(text) {
    return String(text || "")
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function money(amount, symbol) {
    const n = Number(amount) || 0;
    const sign = n < 0 ? "-" : "";
    return `${sign}${symbol || ""}${Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
  }
  function fmtDate(ms) {
    if (!ms) return "-";
    return new Date(ms).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  }
  function fmtQty(q) {
    const n = Number(q) || 0;
    return Number.isInteger(n) ? String(n) : String(n);
  }

  function setText(doc, size, color, bold) {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
  }
  function drawLine(doc, x1, y1, x2, y2, color, width) {
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(width);
    doc.line(x1, y1, x2, y2);
  }
  function fillRect(doc, x, y, w, h, color) {
    doc.setFillColor(color[0], color[1], color[2]);
    doc.rect(x, y, w, h, "F");
  }

  // Starts a fresh page (no repeated header — these are trailing/summary
  // sections, not the line-items table) if the given block won't fit above
  // the footer, returning the (possibly reset) y to draw at.
  function ensureRoom(doc, y, neededHeight) {
    if (y + neededHeight > PAGE_HEIGHT - 60) {
      doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      return MARGIN;
    }
    return y;
  }

  function drawTableHeader(doc, y, colDesc, colQty, colPrice, colTotal) {
    fillRect(doc, MARGIN, y, PAGE_WIDTH - 2 * MARGIN, 22, BRAND_BLACK);
    setText(doc, 9.5, WHITE, true);
    doc.text("DESCRIPTION", colDesc + 8, y + 15, { align: "left" });
    doc.text("QTY", colQty + 30, y + 15, { align: "right" });
    doc.text("UNIT PRICE", colPrice + 55, y + 15, { align: "right" });
    doc.text("AMOUNT", colTotal, y + 15, { align: "right" });
    return y + 22;
  }

  async function renderDocument(opts) {
    const {
      settings, customer, docTitle, docNumber,
      dateLabel, dateValue, secondDateLabel, secondDateValue,
      lines, subtotal, taxRatePercent, taxAmount, total, amountPaid,
      notes, fileNamePrefix
    } = opts;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: [PAGE_WIDTH, PAGE_HEIGHT] });
    const rightX = PAGE_WIDTH - MARGIN;
    let y = MARGIN;

    // ---- Header: logo + company details ----
    const logoSrc = (settings.logoDataUrl && settings.logoDataUrl.trim()) || "images/logo-pdf.png";
    const logo = await loadLogoAsset(logoSrc);
    if (logo && logo.width && logo.height) {
      const logoHeight = 56;
      const logoWidth = logoHeight * (logo.width / logo.height);
      try {
        doc.addImage(logo.canvas, "PNG", MARGIN, y, logoWidth, logoHeight);
      } catch (e) {
        // If the image can't be embedded (e.g. unsupported format), skip it silently.
      }
    }

    let companyY = y + 4 + 10; // jsPDF text baseline sits differently to Canvas; nudge down to align with logo
    setText(doc, 13, BRAND_BLACK, true);
    doc.text(settings.companyName || "", rightX, companyY, { align: "right" });
    companyY += 15;
    setText(doc, 10, BRAND_SILVER, false);
    doc.text(settings.address || "", rightX, companyY, { align: "right" });
    companyY += 13;
    doc.text(`Tel: ${settings.phone || ""}`, rightX, companyY, { align: "right" });
    if (settings.email) {
      companyY += 13;
      doc.text(settings.email, rightX, companyY, { align: "right" });
    }

    y += 75;
    drawLine(doc, MARGIN, y, PAGE_WIDTH - MARGIN, y, DIVIDER, 1.5);
    y += 30;

    // ---- Title block ----
    setText(doc, 24, BRAND_ORANGE, true);
    doc.text(docTitle, MARGIN, y, { align: "left" });
    setText(doc, 11, BRAND_BLACK, true);
    doc.text(`No: ${docNumber}`, rightX, y - 16, { align: "right" });
    setText(doc, 10, BRAND_BLACK, false);
    doc.text(`${dateLabel}: ${dateValue}`, rightX, y, { align: "right" });
    doc.text(`${secondDateLabel}: ${secondDateValue}`, rightX, y + 14, { align: "right" });
    y += 36;

    // ---- Bill To ----
    setText(doc, 9, BRAND_SILVER, true);
    doc.text("BILL TO", MARGIN, y, { align: "left" });
    y += 15;
    setText(doc, 12, BRAND_BLACK, true);
    doc.text((customer && customer.name) || "Walk-in Customer", MARGIN, y, { align: "left" });
    y += 15;
    setText(doc, 10, BRAND_BLACK, false);
    if (customer && customer.address) {
      doc.text(customer.address, MARGIN, y, { align: "left" });
      y += 13;
    }
    if (customer && customer.phone) {
      doc.text(`Tel: ${customer.phone}`, MARGIN, y, { align: "left" });
      y += 13;
    }
    if (customer && customer.email) {
      doc.text(customer.email, MARGIN, y, { align: "left" });
      y += 13;
    }
    y += 12;

    // ---- Table ----
    const colDesc = MARGIN;
    const colQty = PAGE_WIDTH - MARGIN - 190;
    const colPrice = PAGE_WIDTH - MARGIN - 120;
    const colTotal = PAGE_WIDTH - MARGIN;

    y = drawTableHeader(doc, y, colDesc, colQty, colPrice, colTotal);

    setText(doc, 10, BRAND_BLACK, false);
    let rowIndex = 0;
    for (const line of lines) {
      setText(doc, 10, BRAND_BLACK, false);
      const wrapped = doc.splitTextToSize(line.description || "", colQty - colDesc - 16);
      const rowHeight = Math.max(20, 17 * wrapped.length);

      if (y + rowHeight > PAGE_HEIGHT - 140) {
        doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = MARGIN;
        y = drawTableHeader(doc, y, colDesc, colQty, colPrice, colTotal);
      }

      if (rowIndex % 2 === 1) {
        fillRect(doc, MARGIN, y, PAGE_WIDTH - 2 * MARGIN, rowHeight, LIGHT_GRAY);
      }

      setText(doc, 10, BRAND_BLACK, false);
      let lineY = y + 14;
      for (const w of wrapped) {
        doc.text(w, colDesc + 8, lineY, { align: "left" });
        lineY += 17;
      }
      doc.text(fmtQty(line.quantity), colQty + 30, y + 14, { align: "right" });
      doc.text(money(line.unitPrice, settings.currencySymbol), colPrice + 55, y + 14, { align: "right" });
      doc.text(money(line.lineTotal, settings.currencySymbol), colTotal, y + 14, { align: "right" });

      y += rowHeight;
      drawLine(doc, MARGIN, y, PAGE_WIDTH - MARGIN, y, DIVIDER, 0.75);
      rowIndex++;
    }

    y += 20;

    // ---- Totals ----
    const totalsLabelX = colPrice - 20;
    setText(doc, 10, BRAND_BLACK, false);
    doc.text("Subtotal", totalsLabelX, y, { align: "right" });
    doc.text(money(subtotal, settings.currencySymbol), colTotal, y, { align: "right" });
    y += 16;
    if (taxRatePercent > 0) {
      doc.text(`Tax (${taxRatePercent.toFixed(1)}%)`, totalsLabelX, y, { align: "right" });
      doc.text(money(taxAmount, settings.currencySymbol), colTotal, y, { align: "right" });
      y += 16;
    }
    drawLine(doc, totalsLabelX - 100, y, colTotal, y, BRAND_BLACK, 1);
    y += 16;
    setText(doc, 12, BRAND_ORANGE, true);
    doc.text("TOTAL", totalsLabelX, y, { align: "right" });
    doc.text(money(total, settings.currencySymbol), colTotal, y, { align: "right" });

    if (amountPaid !== null && amountPaid !== undefined) {
      y += 18;
      setText(doc, 10, BRAND_BLACK, false);
      doc.text("Amount Paid", totalsLabelX, y, { align: "right" });
      doc.text(money(amountPaid, settings.currencySymbol), colTotal, y, { align: "right" });
      y += 16;
      setText(doc, 11, BRAND_BLACK, true);
      doc.text("Balance Due", totalsLabelX, y, { align: "right" });
      doc.text(money(total - amountPaid, settings.currencySymbol), colTotal, y, { align: "right" });
    }

    // ---- Notes ----
    if (notes && notes.trim()) {
      y = ensureRoom(doc, y, 32 + 15 + 14);
      y += 32;
      setText(doc, 9, BRAND_SILVER, true);
      doc.text("NOTES", MARGIN, y, { align: "left" });
      y += 15;
      setText(doc, 10, BRAND_BLACK, false);
      const wrapped = doc.splitTextToSize(notes, PAGE_WIDTH - 2 * MARGIN);
      for (const w of wrapped) {
        y = ensureRoom(doc, y, 14);
        doc.text(w, MARGIN, y, { align: "left" });
        y += 14;
      }
    }

    // ---- Payment Details (bank details from Settings, only if filled in) ----
    const hasBankDetails = settings.bankName || settings.accountName || settings.accountNumber || settings.branchName;
    if (hasBankDetails) {
      y = ensureRoom(doc, y, 32 + 15 + 14);
      y += 32;
      setText(doc, 9, BRAND_SILVER, true);
      doc.text("PAYMENT DETAILS", MARGIN, y, { align: "left" });
      y += 15;
      setText(doc, 10, BRAND_BLACK, false);
      const bankLines = [
        settings.bankName ? `Bank: ${settings.bankName}` : null,
        settings.accountName ? `Account Name: ${settings.accountName}` : null,
        settings.accountNumber ? `Account Number: ${settings.accountNumber}` : null,
        settings.branchName ? `Branch: ${settings.branchName}` : null
      ].filter(Boolean);
      for (const line of bankLines) {
        y = ensureRoom(doc, y, 14);
        doc.text(line, MARGIN, y, { align: "left" });
        y += 14;
      }
    }

    // ---- Terms & Conditions (from Settings, only if filled in) ----
    if (settings.terms && settings.terms.trim()) {
      y = ensureRoom(doc, y, 32 + 15 + 13);
      y += 32;
      setText(doc, 9, BRAND_SILVER, true);
      doc.text("TERMS & CONDITIONS", MARGIN, y, { align: "left" });
      y += 15;
      setText(doc, 9.5, BRAND_BLACK, false);
      const wrapped = doc.splitTextToSize(settings.terms.trim(), PAGE_WIDTH - 2 * MARGIN);
      for (const w of wrapped) {
        y = ensureRoom(doc, y, 13);
        doc.text(w, MARGIN, y, { align: "left" });
        y += 13;
      }
    }

    // ---- Footer ----
    y = ensureRoom(doc, y, 40); // keep the thank-you line from overlapping trailing content
    const footerY = PAGE_HEIGHT - 40;
    drawLine(doc, MARGIN, footerY - 14, PAGE_WIDTH - MARGIN, footerY - 14, DIVIDER, 0.75);
    setText(doc, 9, BRAND_SILVER, false);
    doc.text(`Thank you for choosing ${settings.companyName || "us"}!`, PAGE_WIDTH / 2, footerY, { align: "center" });

    // Saved filename leads with the client's name, followed by the document
    // number (e.g. "Takudzwa Moyo Transport - QT-0001.pdf"), so files are
    // easy to find/sort by customer once several have piled up in Downloads.
    const clientName = sanitizeForFilename((customer && customer.name) || "Walk-in Customer");
    const safeNumber = String(docNumber || "").replace(/[^A-Za-z0-9-]/g, "_");
    const fileName = `${clientName} - ${safeNumber}.pdf`;
    doc.save(fileName);
    return fileName;
  }

  async function generateQuotationPdf(settings, customer, existing) {
    const q = existing.quotation;
    const lines = existing.lineItems
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, lineTotal: l.lineTotal }));
    return renderDocument({
      settings, customer,
      docTitle: "QUOTATION",
      docNumber: q.quoteNumber,
      dateLabel: "Date", dateValue: fmtDate(q.dateCreated),
      secondDateLabel: "Valid Until", secondDateValue: fmtDate(q.validUntil),
      lines,
      subtotal: q.subtotal, taxRatePercent: q.taxRatePercent || 0, taxAmount: q.taxAmount, total: q.total,
      amountPaid: null,
      notes: q.notes,
      fileNamePrefix: "Quotation"
    });
  }

  async function generateInvoicePdf(settings, customer, existing) {
    const inv = existing.invoice;
    const lines = existing.lineItems
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, lineTotal: l.lineTotal }));
    return renderDocument({
      settings, customer,
      docTitle: "INVOICE",
      docNumber: inv.invoiceNumber,
      dateLabel: "Date", dateValue: fmtDate(inv.dateCreated),
      secondDateLabel: "Due Date", secondDateValue: fmtDate(inv.dueDate),
      lines,
      subtotal: inv.subtotal, taxRatePercent: inv.taxRatePercent || 0, taxAmount: inv.taxAmount, total: inv.total,
      amountPaid: inv.amountPaid,
      notes: inv.notes,
      fileNamePrefix: "Invoice"
    });
  }

  window.FoxPdf = { generateQuotationPdf, generateInvoicePdf };
})();
