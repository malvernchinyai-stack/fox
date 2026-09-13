package com.foxmotorspares.app.pdf

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import com.foxmotorspares.app.R
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.InvoiceWithLineItems
import com.foxmotorspares.app.data.entity.QuotationWithLineItems
import com.foxmotorspares.app.util.formatDate
import com.foxmotorspares.app.util.formatMoney
import com.foxmotorspares.app.util.formatQuantity
import java.io.File
import java.io.FileOutputStream

/**
 * Renders branded quotation / invoice PDFs entirely offline using Android's
 * built-in PdfDocument + Canvas APIs (no external PDF library required).
 */
object PdfGenerator {

    private const val PAGE_WIDTH = 595   // A4 @ 72dpi
    private const val PAGE_HEIGHT = 842
    private const val MARGIN = 40f

    private val BRAND_ORANGE = Color.parseColor("#EE5D03")
    private val BRAND_BLACK = Color.parseColor("#0D0D0D")
    private val BRAND_SILVER = Color.parseColor("#868686")
    private val LIGHT_GRAY = Color.parseColor("#F2F2F2")
    private val DIVIDER = Color.parseColor("#E0E0E0")

    data class Line(val description: String, val quantity: Double, val unitPrice: Double, val lineTotal: Double)

    fun generateQuotationPdf(
        context: Context,
        settings: CompanySettings,
        customer: Customer,
        quotation: QuotationWithLineItems
    ): File {
        val lines = quotation.lineItems.sortedBy { it.sortOrder }.map {
            Line(it.description, it.quantity, it.unitPrice, it.lineTotal)
        }
        return renderDocument(
            context = context,
            settings = settings,
            customer = customer,
            docTitle = "QUOTATION",
            docNumber = quotation.quotation.quoteNumber,
            dateLabel = "Date",
            dateValue = formatDate(quotation.quotation.dateCreated),
            secondDateLabel = "Valid Until",
            secondDateValue = formatDate(quotation.quotation.validUntil),
            lines = lines,
            subtotal = quotation.quotation.subtotal,
            taxRatePercent = quotation.quotation.taxRatePercent,
            taxAmount = quotation.quotation.taxAmount,
            total = quotation.quotation.total,
            amountPaid = null,
            notes = quotation.quotation.notes,
            fileNamePrefix = "Quotation"
        )
    }

    fun generateInvoicePdf(
        context: Context,
        settings: CompanySettings,
        customer: Customer,
        invoice: InvoiceWithLineItems
    ): File {
        val lines = invoice.lineItems.sortedBy { it.sortOrder }.map {
            Line(it.description, it.quantity, it.unitPrice, it.lineTotal)
        }
        return renderDocument(
            context = context,
            settings = settings,
            customer = customer,
            docTitle = "INVOICE",
            docNumber = invoice.invoice.invoiceNumber,
            dateLabel = "Date",
            dateValue = formatDate(invoice.invoice.dateCreated),
            secondDateLabel = "Due Date",
            secondDateValue = formatDate(invoice.invoice.dueDate),
            lines = lines,
            subtotal = invoice.invoice.subtotal,
            taxRatePercent = invoice.invoice.taxRatePercent,
            taxAmount = invoice.invoice.taxAmount,
            total = invoice.invoice.total,
            amountPaid = invoice.invoice.amountPaid,
            notes = invoice.invoice.notes,
            fileNamePrefix = "Invoice"
        )
    }

    fun shareUriFor(context: Context, file: File) =
        FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)

    private fun renderDocument(
        context: Context,
        settings: CompanySettings,
        customer: Customer,
        docTitle: String,
        docNumber: String,
        dateLabel: String,
        dateValue: String,
        secondDateLabel: String,
        secondDateValue: String,
        lines: List<Line>,
        subtotal: Double,
        taxRatePercent: Double,
        taxAmount: Double,
        total: Double,
        amountPaid: Double?,
        notes: String,
        fileNamePrefix: String
    ): File {
        val document = PdfDocument()
        var pageNumber = 1
        var page = document.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
        var canvas = page.canvas
        var y = MARGIN

        // ---- Header: logo + company details ----
        val logoBitmap = runCatching {
            BitmapFactory.decodeResource(context.resources, R.drawable.logo_full)
        }.getOrNull()

        if (logoBitmap != null) {
            val logoHeight = 56f
            val logoWidth = logoHeight * (logoBitmap.width.toFloat() / logoBitmap.height.toFloat())
            val destRect = RectF(MARGIN, y, MARGIN + logoWidth, y + logoHeight)
            canvas.drawBitmap(logoBitmap, null, destRect, Paint(Paint.ANTI_ALIAS_FLAG))
        }

        val companyPaint = textPaint(10f, BRAND_SILVER)
        val companyNamePaint = textPaint(13f, BRAND_BLACK, bold = true)
        val rightX = PAGE_WIDTH - MARGIN
        var companyY = y + 4f
        canvas.drawTextAlign(settings.companyName, rightX, companyY, companyNamePaint, right = true)
        companyY += 15f
        canvas.drawTextAlign(settings.address, rightX, companyY, companyPaint, right = true)
        companyY += 13f
        canvas.drawTextAlign("Tel: ${settings.phone}", rightX, companyY, companyPaint, right = true)
        if (settings.email.isNotBlank()) {
            companyY += 13f
            canvas.drawTextAlign(settings.email, rightX, companyY, companyPaint, right = true)
        }

        y += 75f
        canvas.drawLine(MARGIN, y, PAGE_WIDTH - MARGIN, y, linePaint(DIVIDER, 1.5f))
        y += 30f

        // ---- Title block ----
        canvas.drawText(docTitle, MARGIN, y, textPaint(24f, BRAND_ORANGE, bold = true))
        val metaPaint = textPaint(10f, BRAND_BLACK)
        canvas.drawTextAlign("No: $docNumber", rightX, y - 16f, textPaint(11f, BRAND_BLACK, bold = true), right = true)
        canvas.drawTextAlign("$dateLabel: $dateValue", rightX, y, metaPaint, right = true)
        canvas.drawTextAlign("$secondDateLabel: $secondDateValue", rightX, y + 14f, metaPaint, right = true)
        y += 36f

        // ---- Bill To ----
        canvas.drawText("BILL TO", MARGIN, y, textPaint(9f, BRAND_SILVER, bold = true))
        y += 15f
        canvas.drawText(customer.name, MARGIN, y, textPaint(12f, BRAND_BLACK, bold = true))
        y += 15f
        if (customer.address.isNotBlank()) {
            canvas.drawText(customer.address, MARGIN, y, textPaint(10f, BRAND_BLACK))
            y += 13f
        }
        if (customer.phone.isNotBlank()) {
            canvas.drawText("Tel: ${customer.phone}", MARGIN, y, textPaint(10f, BRAND_BLACK))
            y += 13f
        }
        if (customer.email.isNotBlank()) {
            canvas.drawText(customer.email, MARGIN, y, textPaint(10f, BRAND_BLACK))
            y += 13f
        }
        y += 12f

        // ---- Table header ----
        val colDesc = MARGIN
        val colQty = PAGE_WIDTH - MARGIN - 190f
        val colPrice = PAGE_WIDTH - MARGIN - 120f
        val colTotal = PAGE_WIDTH - MARGIN

        canvas.drawRect(MARGIN, y, PAGE_WIDTH - MARGIN, y + 22f, fillPaint(BRAND_BLACK))
        val headerTextPaint = textPaint(9.5f, Color.WHITE, bold = true)
        canvas.drawText("DESCRIPTION", colDesc + 8f, y + 15f, headerTextPaint)
        canvas.drawTextAlign("QTY", colQty + 30f, y + 15f, headerTextPaint, right = true)
        canvas.drawTextAlign("UNIT PRICE", colPrice + 55f, y + 15f, headerTextPaint, right = true)
        canvas.drawTextAlign("AMOUNT", colTotal, y + 15f, headerTextPaint, right = true)
        y += 22f

        val rowTextPaint = textPaint(10f, BRAND_BLACK)
        var rowIndex = 0
        for (line in lines) {
            val wrapped = wrapText(line.description, rowTextPaint, colQty - colDesc - 16f)
            val rowHeight = (17f * wrapped.size).coerceAtLeast(20f)

            if (y + rowHeight > PAGE_HEIGHT - 140f) {
                document.finishPage(page)
                pageNumber += 1
                page = document.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
                canvas = page.canvas
                y = MARGIN
                canvas.drawRect(MARGIN, y, PAGE_WIDTH - MARGIN, y + 22f, fillPaint(BRAND_BLACK))
                canvas.drawText("DESCRIPTION", colDesc + 8f, y + 15f, headerTextPaint)
                canvas.drawTextAlign("QTY", colQty + 30f, y + 15f, headerTextPaint, right = true)
                canvas.drawTextAlign("UNIT PRICE", colPrice + 55f, y + 15f, headerTextPaint, right = true)
                canvas.drawTextAlign("AMOUNT", colTotal, y + 15f, headerTextPaint, right = true)
                y += 22f
            }

            if (rowIndex % 2 == 1) {
                canvas.drawRect(MARGIN, y, PAGE_WIDTH - MARGIN, y + rowHeight, fillPaint(LIGHT_GRAY))
            }
            var lineY = y + 14f
            for (w in wrapped) {
                canvas.drawText(w, colDesc + 8f, lineY, rowTextPaint)
                lineY += 17f
            }
            canvas.drawTextAlign(formatQuantity(line.quantity), colQty + 30f, y + 14f, rowTextPaint, right = true)
            canvas.drawTextAlign(formatMoney(line.unitPrice, settings.currencySymbol), colPrice + 55f, y + 14f, rowTextPaint, right = true)
            canvas.drawTextAlign(formatMoney(line.lineTotal, settings.currencySymbol), colTotal, y + 14f, rowTextPaint, right = true)

            y += rowHeight
            canvas.drawLine(MARGIN, y, PAGE_WIDTH - MARGIN, y, linePaint(DIVIDER, 0.75f))
            rowIndex++
        }

        y += 20f

        // ---- Totals ----
        val totalsLabelX = colPrice - 20f
        canvas.drawTextAlign("Subtotal", totalsLabelX, y, textPaint(10f, BRAND_BLACK), right = true)
        canvas.drawTextAlign(formatMoney(subtotal, settings.currencySymbol), colTotal, y, textPaint(10f, BRAND_BLACK), right = true)
        y += 16f
        if (taxRatePercent > 0.0) {
            canvas.drawTextAlign("Tax (${"%.1f".format(taxRatePercent)}%)", totalsLabelX, y, textPaint(10f, BRAND_BLACK), right = true)
            canvas.drawTextAlign(formatMoney(taxAmount, settings.currencySymbol), colTotal, y, textPaint(10f, BRAND_BLACK), right = true)
            y += 16f
        }
        canvas.drawLine(totalsLabelX - 100f, y, colTotal, y, linePaint(BRAND_BLACK, 1f))
        y += 16f
        canvas.drawTextAlign("TOTAL", totalsLabelX, y, textPaint(12f, BRAND_ORANGE, bold = true), right = true)
        canvas.drawTextAlign(formatMoney(total, settings.currencySymbol), colTotal, y, textPaint(12f, BRAND_ORANGE, bold = true), right = true)

        if (amountPaid != null) {
            y += 18f
            canvas.drawTextAlign("Amount Paid", totalsLabelX, y, textPaint(10f, BRAND_BLACK), right = true)
            canvas.drawTextAlign(formatMoney(amountPaid, settings.currencySymbol), colTotal, y, textPaint(10f, BRAND_BLACK), right = true)
            y += 16f
            canvas.drawTextAlign("Balance Due", totalsLabelX, y, textPaint(11f, BRAND_BLACK, bold = true), right = true)
            canvas.drawTextAlign(formatMoney(total - amountPaid, settings.currencySymbol), colTotal, y, textPaint(11f, BRAND_BLACK, bold = true), right = true)
        }

        // ---- Notes ----
        if (notes.isNotBlank()) {
            y += 32f
            canvas.drawText("NOTES", MARGIN, y, textPaint(9f, BRAND_SILVER, bold = true))
            y += 15f
            wrapText(notes, textPaint(10f, BRAND_BLACK), PAGE_WIDTH - 2 * MARGIN).forEach { w ->
                canvas.drawText(w, MARGIN, y, textPaint(10f, BRAND_BLACK))
                y += 14f
            }
        }

        // ---- Footer ----
        val footerY = PAGE_HEIGHT - 40f
        canvas.drawLine(MARGIN, footerY - 14f, PAGE_WIDTH - MARGIN, footerY - 14f, linePaint(DIVIDER, 0.75f))
        canvas.drawTextAlign(
            "Thank you for choosing ${settings.companyName}!",
            PAGE_WIDTH / 2f, footerY, textPaint(9f, BRAND_SILVER), center = true
        )

        document.finishPage(page)

        val docsDir = File(context.getExternalFilesDir(null), "documents").apply { mkdirs() }
        val safeNumber = docNumber.replace(Regex("[^A-Za-z0-9-]"), "_")
        val outFile = File(docsDir, "${fileNamePrefix}_${safeNumber}.pdf")
        FileOutputStream(outFile).use { document.writeTo(it) }
        document.close()
        return outFile
    }

    // ---- drawing helpers ----

    private fun textPaint(size: Float, color: Int, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size
        this.color = color
        isFakeBoldText = bold
    }

    private fun linePaint(color: Int, width: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = color
        strokeWidth = width
        style = Paint.Style.STROKE
    }

    private fun fillPaint(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = color
        style = Paint.Style.FILL
    }

    private fun Canvas.drawTextAlign(text: String, x: Float, y: Float, paint: Paint, right: Boolean = false, center: Boolean = false) {
        val original = paint.textAlign
        paint.textAlign = when {
            center -> Paint.Align.CENTER
            right -> Paint.Align.RIGHT
            else -> Paint.Align.LEFT
        }
        drawText(text, x, y, paint)
        paint.textAlign = original
    }

    private fun wrapText(text: String, paint: Paint, maxWidth: Float): List<String> {
        if (text.isBlank()) return listOf("")
        val words = text.split(" ")
        val lines = mutableListOf<String>()
        var current = StringBuilder()
        for (word in words) {
            val candidate = if (current.isEmpty()) word else "${current} $word"
            if (paint.measureText(candidate) > maxWidth && current.isNotEmpty()) {
                lines.add(current.toString())
                current = StringBuilder(word)
            } else {
                current = StringBuilder(candidate)
            }
        }
        if (current.isNotEmpty()) lines.add(current.toString())
        return lines.ifEmpty { listOf("") }
    }
}
