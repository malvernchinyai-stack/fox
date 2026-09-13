package com.foxmotorspares.app.data.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

/**
 * Singleton row (id is always 1) holding the company profile used on
 * quotations, invoices and the dashboard header.
 */
@Entity(tableName = "company_settings")
data class CompanySettings(
    @PrimaryKey val id: Int = 1,
    val companyName: String = "Fox Motor Spares",
    val phone: String = "0773776238",
    val address: String = "17045 Calton Road, Granite Side, Harare",
    val email: String = "",
    val currencySymbol: String = "US$",
    val defaultTaxRatePercent: Double = 0.0,
    val quotationValidityDays: Int = 14,
    val invoiceDueDays: Int = 7
)
