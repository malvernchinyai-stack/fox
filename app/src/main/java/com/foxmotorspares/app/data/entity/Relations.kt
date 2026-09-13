package com.foxmotorspares.app.data.entity

import androidx.room.Embedded
import androidx.room.Relation

data class QuotationWithLineItems(
    @Embedded val quotation: Quotation,
    @Relation(
        parentColumn = "id",
        entityColumn = "quotationId"
    )
    val lineItems: List<QuotationLineItem>
)

data class InvoiceWithLineItems(
    @Embedded val invoice: Invoice,
    @Relation(
        parentColumn = "id",
        entityColumn = "invoiceId"
    )
    val lineItems: List<InvoiceLineItem>
)
