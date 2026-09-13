package com.foxmotorspares.app.data.entity

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

enum class QuotationStatus {
    DRAFT,
    SENT,
    ACCEPTED,
    REJECTED,
    CONVERTED
}

@Entity(
    tableName = "quotations",
    foreignKeys = [
        ForeignKey(
            entity = Customer::class,
            parentColumns = ["id"],
            childColumns = ["customerId"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [Index("customerId")]
)
data class Quotation(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val quoteNumber: String,
    val customerId: Long,
    val dateCreated: Long = System.currentTimeMillis(),
    val validUntil: Long? = null,
    val status: QuotationStatus = QuotationStatus.DRAFT,
    val notes: String = "",
    val taxRatePercent: Double = 0.0,
    val subtotal: Double = 0.0,
    val taxAmount: Double = 0.0,
    val total: Double = 0.0,
    val convertedInvoiceId: Long? = null
)

@Entity(
    tableName = "quotation_line_items",
    foreignKeys = [
        ForeignKey(
            entity = Quotation::class,
            parentColumns = ["id"],
            childColumns = ["quotationId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = Item::class,
            parentColumns = ["id"],
            childColumns = ["itemId"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [Index("quotationId"), Index("itemId")]
)
data class QuotationLineItem(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val quotationId: Long,
    val itemId: Long? = null,
    val description: String,
    val quantity: Double = 1.0,
    val unitPrice: Double = 0.0,
    val lineTotal: Double = 0.0,
    val sortOrder: Int = 0
)
