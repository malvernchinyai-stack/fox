package com.foxmotorspares.app.util

import java.text.SimpleDateFormat
import java.util.Locale

fun formatMoney(amount: Double, currencySymbol: String = "US$"): String {
    val sign = if (amount < 0) "-" else ""
    return "$sign$currencySymbol${"%,.2f".format(kotlin.math.abs(amount))}"
}

fun formatDate(millis: Long?): String {
    if (millis == null) return "-"
    val sdf = SimpleDateFormat("dd MMM yyyy", Locale.getDefault())
    return sdf.format(millis)
}

fun formatQuantity(qty: Double): String {
    return if (qty == qty.toLong().toDouble()) qty.toLong().toString() else qty.toString()
}
