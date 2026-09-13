package com.foxmotorspares.app.ui.quotations

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.QuotationWithLineItems
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

data class QuotationRow(val data: QuotationWithLineItems, val customerName: String)

class QuotationsListViewModel(private val repository: FoxRepository) : ViewModel() {
    val rows: StateFlow<List<QuotationRow>> = combine(
        repository.observeQuotations(),
        repository.observeCustomers()
    ) { quotations, customers ->
        val nameById = customers.associate { it.id to it.name }
        quotations.map { QuotationRow(it, nameById[it.quotation.customerId] ?: "Unknown Customer") }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
}
