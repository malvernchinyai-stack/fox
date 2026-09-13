package com.foxmotorspares.app.ui.invoices

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.InvoiceWithLineItems
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

data class InvoiceRow(val data: InvoiceWithLineItems, val customerName: String)

class InvoicesListViewModel(private val repository: FoxRepository) : ViewModel() {
    val rows: StateFlow<List<InvoiceRow>> = combine(
        repository.observeInvoices(),
        repository.observeCustomers()
    ) { invoices, customers ->
        val nameById = customers.associate { it.id to it.name }
        invoices.map { InvoiceRow(it, nameById[it.invoice.customerId] ?: "Unknown Customer") }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
}
