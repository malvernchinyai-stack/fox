package com.foxmotorspares.app.repository

import com.foxmotorspares.app.data.AppDatabase
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.Invoice
import com.foxmotorspares.app.data.entity.InvoiceLineItem
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.data.entity.InvoiceWithLineItems
import com.foxmotorspares.app.data.entity.Item
import com.foxmotorspares.app.data.entity.Quotation
import com.foxmotorspares.app.data.entity.QuotationLineItem
import com.foxmotorspares.app.data.entity.QuotationStatus
import com.foxmotorspares.app.data.entity.QuotationWithLineItems
import kotlinx.coroutines.flow.Flow

/**
 * Single access point for all local (offline) data operations. Screens talk
 * to view models, view models talk to this repository, the repository talks
 * to Room. Nothing in this app touches the network.
 */
class FoxRepository(private val db: AppDatabase) {

    // ---- Company settings ----
    fun observeCompanySettings(): Flow<CompanySettings?> = db.companySettingsDao().observe()
    suspend fun getCompanySettings(): CompanySettings =
        db.companySettingsDao().get() ?: CompanySettings().also { db.companySettingsDao().upsert(it) }
    suspend fun saveCompanySettings(settings: CompanySettings) = db.companySettingsDao().upsert(settings)

    // ---- Customers ----
    fun observeCustomers(): Flow<List<Customer>> = db.customerDao().observeAll()
    fun searchCustomers(query: String): Flow<List<Customer>> = db.customerDao().search(query)
    fun observeCustomer(id: Long): Flow<Customer?> = db.customerDao().observeById(id)
    suspend fun getCustomer(id: Long): Customer? = db.customerDao().getById(id)
    suspend fun saveCustomer(customer: Customer): Long =
        if (customer.id == 0L) db.customerDao().insert(customer) else {
            db.customerDao().update(customer); customer.id
        }
    suspend fun deleteCustomer(customer: Customer) = db.customerDao().delete(customer)

    // ---- Items / inventory ----
    fun observeItems(): Flow<List<Item>> = db.itemDao().observeAll()
    fun searchItems(query: String): Flow<List<Item>> = db.itemDao().search(query)
    fun observeLowStockItems(): Flow<List<Item>> = db.itemDao().observeLowStock()
    suspend fun getItem(id: Long): Item? = db.itemDao().getById(id)
    suspend fun saveItem(item: Item): Long =
        if (item.id == 0L) db.itemDao().insert(item) else {
            db.itemDao().update(item); item.id
        }
    suspend fun deleteItem(item: Item) = db.itemDao().delete(item)

    // ---- Quotations ----
    fun observeQuotations(): Flow<List<QuotationWithLineItems>> = db.quotationDao().observeAllWithLineItems()
    fun observeQuotation(id: Long): Flow<QuotationWithLineItems?> = db.quotationDao().observeWithLineItems(id)
    suspend fun getQuotation(id: Long): QuotationWithLineItems? = db.quotationDao().getWithLineItems(id)

    suspend fun nextQuoteNumber(): String {
        val count = db.quotationDao().countAll()
        return "QT-%04d".format(count + 1)
    }

    suspend fun saveQuotation(quotation: Quotation, lineItems: List<QuotationLineItem>): Long =
        db.quotationDao().saveWithLineItems(quotation, lineItems)

    suspend fun deleteQuotation(quotation: Quotation) = db.quotationDao().deleteQuotation(quotation)

    /** Creates a new invoice pre-filled from an accepted quotation and links the two records. */
    suspend fun convertQuotationToInvoice(quotationId: Long): Long? {
        val quoteWithItems = db.quotationDao().getWithLineItems(quotationId) ?: return null
        val invoiceNumber = nextInvoiceNumber()
        val settings = getCompanySettings()
        val dueDate = System.currentTimeMillis() + settings.invoiceDueDays * 24L * 60 * 60 * 1000

        val invoice = Invoice(
            invoiceNumber = invoiceNumber,
            customerId = quoteWithItems.quotation.customerId,
            quotationId = quotationId,
            dueDate = dueDate,
            status = InvoiceStatus.UNPAID,
            notes = quoteWithItems.quotation.notes,
            taxRatePercent = quoteWithItems.quotation.taxRatePercent,
            subtotal = quoteWithItems.quotation.subtotal,
            taxAmount = quoteWithItems.quotation.taxAmount,
            total = quoteWithItems.quotation.total
        )
        val invoiceLineItems = quoteWithItems.lineItems.map {
            InvoiceLineItem(
                invoiceId = 0,
                itemId = it.itemId,
                description = it.description,
                quantity = it.quantity,
                unitPrice = it.unitPrice,
                lineTotal = it.lineTotal
            )
        }
        val invoiceId = db.invoiceDao().saveWithLineItems(invoice, invoiceLineItems)

        // Decrement stock for line items linked to inventory
        invoiceLineItems.forEach { line ->
            line.itemId?.let { itemId -> db.itemDao().decrementStock(itemId, line.quantity.toInt()) }
        }

        db.quotationDao().updateQuotation(
            quoteWithItems.quotation.copy(status = QuotationStatus.CONVERTED, convertedInvoiceId = invoiceId)
        )
        return invoiceId
    }

    // ---- Invoices ----
    fun observeInvoices(): Flow<List<InvoiceWithLineItems>> = db.invoiceDao().observeAllWithLineItems()
    fun observeInvoice(id: Long): Flow<InvoiceWithLineItems?> = db.invoiceDao().observeWithLineItems(id)
    suspend fun getInvoice(id: Long): InvoiceWithLineItems? = db.invoiceDao().getWithLineItems(id)
    fun observeTotalOutstanding(): Flow<Double> = db.invoiceDao().observeTotalOutstanding()

    suspend fun nextInvoiceNumber(): String {
        val count = db.invoiceDao().countAll()
        return "INV-%04d".format(count + 1)
    }

    suspend fun saveInvoice(invoice: Invoice, lineItems: List<InvoiceLineItem>): Long =
        db.invoiceDao().saveWithLineItems(invoice, lineItems)

    suspend fun deleteInvoice(invoice: Invoice) = db.invoiceDao().deleteInvoice(invoice)

    suspend fun recordPayment(invoice: Invoice, amount: Double) {
        val newPaid = (invoice.amountPaid + amount).coerceAtMost(invoice.total)
        val newStatus = when {
            newPaid >= invoice.total -> InvoiceStatus.PAID
            newPaid > 0.0 -> InvoiceStatus.PARTIALLY_PAID
            else -> invoice.status
        }
        db.invoiceDao().updateInvoice(invoice.copy(amountPaid = newPaid, status = newStatus))
    }

    suspend fun updateInvoiceStatus(invoice: Invoice, status: InvoiceStatus) {
        db.invoiceDao().updateInvoice(invoice.copy(status = status))
    }
}

/** Utility to compute subtotal/tax/total consistently across quote & invoice editors. */
data class Totals(val subtotal: Double, val taxAmount: Double, val total: Double)

fun computeTotals(lineTotals: List<Double>, taxRatePercent: Double): Totals {
    val subtotal = lineTotals.sum()
    val taxAmount = subtotal * (taxRatePercent / 100.0)
    val total = subtotal + taxAmount
    return Totals(subtotal, taxAmount, total)
}
