package com.foxmotorspares.app.data.dao

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.foxmotorspares.app.data.entity.Quotation
import com.foxmotorspares.app.data.entity.QuotationLineItem
import com.foxmotorspares.app.data.entity.QuotationWithLineItems
import kotlinx.coroutines.flow.Flow

@Dao
interface QuotationDao {
    @Transaction
    @Query("SELECT * FROM quotations ORDER BY dateCreated DESC")
    fun observeAllWithLineItems(): Flow<List<QuotationWithLineItems>>

    @Transaction
    @Query("SELECT * FROM quotations WHERE id = :id")
    fun observeWithLineItems(id: Long): Flow<QuotationWithLineItems?>

    @Transaction
    @Query("SELECT * FROM quotations WHERE id = :id")
    suspend fun getWithLineItems(id: Long): QuotationWithLineItems?

    @Query("SELECT COUNT(*) FROM quotations")
    suspend fun countAll(): Int

    @Insert
    suspend fun insertQuotation(quotation: Quotation): Long

    @Insert
    suspend fun insertLineItems(lineItems: List<QuotationLineItem>)

    @Update
    suspend fun updateQuotation(quotation: Quotation)

    @Query("DELETE FROM quotation_line_items WHERE quotationId = :quotationId")
    suspend fun clearLineItems(quotationId: Long)

    @Delete
    suspend fun deleteQuotation(quotation: Quotation)

    @Transaction
    suspend fun saveWithLineItems(quotation: Quotation, lineItems: List<QuotationLineItem>): Long {
        val id = if (quotation.id == 0L) {
            insertQuotation(quotation)
        } else {
            updateQuotation(quotation)
            clearLineItems(quotation.id)
            quotation.id
        }
        val itemsWithParent = lineItems.mapIndexed { index, item ->
            item.copy(quotationId = id, sortOrder = index)
        }
        if (itemsWithParent.isNotEmpty()) insertLineItems(itemsWithParent)
        return id
    }
}
