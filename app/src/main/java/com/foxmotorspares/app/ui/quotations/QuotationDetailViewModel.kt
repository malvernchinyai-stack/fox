package com.foxmotorspares.app.ui.quotations

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.QuotationStatus
import com.foxmotorspares.app.data.entity.QuotationWithLineItems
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

data class QuotationDetailState(
    val quotation: QuotationWithLineItems? = null,
    val customer: Customer? = null,
    val settings: CompanySettings = CompanySettings(),
    val deleted: Boolean = false,
    val convertedInvoiceId: Long? = null
)

@OptIn(ExperimentalCoroutinesApi::class)
class QuotationDetailViewModel(
    private val repository: FoxRepository,
    private val quotationId: Long
) : ViewModel() {

    private data class ActionState(val deleted: Boolean = false, val convertedInvoiceId: Long? = null)
    private val _actionState = MutableStateFlow(ActionState())

    private val quotationFlow = repository.observeQuotation(quotationId)
    private val customerFlow = quotationFlow.flatMapLatest { q ->
        if (q == null) flowOf(null) else repository.observeCustomer(q.quotation.customerId)
    }

    val state: StateFlow<QuotationDetailState> = combine(
        quotationFlow,
        customerFlow,
        repository.observeCompanySettings(),
        _actionState
    ) { quotation, customer, settings, action ->
        QuotationDetailState(
            quotation = quotation,
            customer = customer,
            settings = settings ?: CompanySettings(),
            deleted = action.deleted,
            convertedInvoiceId = action.convertedInvoiceId
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), QuotationDetailState())

    fun updateStatus(status: QuotationStatus) {
        val current = state.value.quotation ?: return
        viewModelScope.launch {
            repository.saveQuotation(current.quotation.copy(status = status), current.lineItems)
        }
    }

    fun delete() {
        val current = state.value.quotation?.quotation ?: return
        viewModelScope.launch {
            repository.deleteQuotation(current)
            _actionState.value = ActionState(deleted = true)
        }
    }

    fun convertToInvoice() {
        viewModelScope.launch {
            val invoiceId = repository.convertQuotationToInvoice(quotationId)
            _actionState.value = ActionState(convertedInvoiceId = invoiceId)
        }
    }
}
