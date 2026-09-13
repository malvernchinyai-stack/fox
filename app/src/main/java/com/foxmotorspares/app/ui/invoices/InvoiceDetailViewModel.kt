package com.foxmotorspares.app.ui.invoices

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.data.entity.InvoiceWithLineItems
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class InvoiceDetailState(
    val invoice: InvoiceWithLineItems? = null,
    val customer: Customer? = null,
    val settings: CompanySettings = CompanySettings(),
    val deleted: Boolean = false
)

@OptIn(ExperimentalCoroutinesApi::class)
class InvoiceDetailViewModel(
    private val repository: FoxRepository,
    private val invoiceId: Long
) : ViewModel() {

    private val _deleted = MutableStateFlow(false)

    private val invoiceFlow = repository.observeInvoice(invoiceId)
    private val customerFlow = invoiceFlow.flatMapLatest { inv ->
        if (inv == null) flowOf(null) else repository.observeCustomer(inv.invoice.customerId)
    }

    val state: StateFlow<InvoiceDetailState> = combine(
        invoiceFlow,
        customerFlow,
        repository.observeCompanySettings(),
        _deleted
    ) { invoice, customer, settings, deleted ->
        InvoiceDetailState(invoice, customer, settings ?: CompanySettings(), deleted)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), InvoiceDetailState())

    fun updateStatus(status: InvoiceStatus) {
        val current = state.value.invoice?.invoice ?: return
        viewModelScope.launch {
            repository.updateInvoiceStatus(current, status)
        }
    }

    fun recordPayment(amount: Double) {
        val current = state.value.invoice?.invoice ?: return
        if (amount <= 0.0) return
        viewModelScope.launch {
            repository.recordPayment(current, amount)
        }
    }

    fun delete() {
        val current = state.value.invoice?.invoice ?: return
        viewModelScope.launch {
            repository.deleteInvoice(current)
            _deleted.value = true
        }
    }
}
