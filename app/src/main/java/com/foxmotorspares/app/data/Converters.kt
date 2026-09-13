package com.foxmotorspares.app.data

import androidx.room.TypeConverter
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.data.entity.ItemCategory
import com.foxmotorspares.app.data.entity.QuotationStatus

class Converters {
    @TypeConverter
    fun fromItemCategory(value: ItemCategory): String = value.name

    @TypeConverter
    fun toItemCategory(value: String): ItemCategory =
        runCatching { ItemCategory.valueOf(value) }.getOrDefault(ItemCategory.OTHER)

    @TypeConverter
    fun fromQuotationStatus(value: QuotationStatus): String = value.name

    @TypeConverter
    fun toQuotationStatus(value: String): QuotationStatus =
        runCatching { QuotationStatus.valueOf(value) }.getOrDefault(QuotationStatus.DRAFT)

    @TypeConverter
    fun fromInvoiceStatus(value: InvoiceStatus): String = value.name

    @TypeConverter
    fun toInvoiceStatus(value: String): InvoiceStatus =
        runCatching { InvoiceStatus.valueOf(value) }.getOrDefault(InvoiceStatus.UNPAID)
}
