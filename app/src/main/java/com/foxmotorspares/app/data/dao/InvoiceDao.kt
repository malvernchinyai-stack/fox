package com.foxmotorspares.app.data.dao

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.foxmotorspares.app.data.entity.Invoice
import com.foxmotorspares.app.data.entity.InvoiceLineItem
import com.foxmotorspares.app.data.entity.InvoiceWithLineItems
import kotlinx.coroutines.flow.Flow

@Dao
interface InvoiceDao {
    @Transaction
    @Query("SELECT * FROM invoices ORDER BY dateCreated DESC")
    fun observeAllWithLineItems(): Flow<List<InvoiceWithLineItems>>

    @Transaction
    @Query("SELECT * FROM invoices WHERE id = :id")
    fun observeWithLineItems(id: Long): Flow<InvoiceWithLineItems?>

    @Transaction
    @Query("SELECT * FROM invoices WHERE id = :id")
    suspend fun getWithLineItems(id: Long): InvoiceWithLineItems?

    @Query("SELECT COUNT(*) FROM invoices")
    suspend fun countAll(): Int

    @Query("SELECT COALESCE(SUM(total - amountPaid), 0.0) FROM invoices WHERE status != 'CANCELLED'")
    fun observeTotalOutstanding(): Flow<Double>

    @Insert
    suspend fun insertInvoice(invoice: Invoice): Long

    @Insert
    suspend fun insertLineItems(lineItems: List<InvoiceLineItem>)

    @Update
    suspend fun updateInvoice(invoice: Invoice)

    @Query("DELETE FROM invoice_line_items WHERE invoiceId = :invoiceId")
    suspend fun clearLineItems(invoiceId: Long)

    @Delete
    suspend fun deleteInvoice(invoice: Invoice)

    @Transaction
    suspend fun saveWithLineItems(invoice: Invoice, lineItems: List<InvoiceLineItem>): Long {
        val id = if (invoice.id == 0L) {
            insertInvoice(invoice)
        } else {
            updateInvoice(invoice)
            clearLineItems(invoice.id)
            invoice.id
        }
        val itemsWithParent = lineItems.mapIndexed { index, item ->
            item.copy(invoiceId = id, sortOrder = index)
        }
        if (itemsWithParent.isNotEmpty()) insertLineItems(itemsWithParent)
        return id
    }
}
