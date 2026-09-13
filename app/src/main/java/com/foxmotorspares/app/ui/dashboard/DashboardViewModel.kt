package com.foxmotorspares.app.ui.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach

data class DashboardUiState(
    val companySettings: CompanySettings = CompanySettings(),
    val quotationCount: Int = 0,
    val invoiceCount: Int = 0,
    val unpaidInvoiceCount: Int = 0,
    val totalOutstanding: Double = 0.0,
    val lowStockCount: Int = 0
)

class DashboardViewModel(private val repository: FoxRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(DashboardUiState())
    val uiState: StateFlow<DashboardUiState> = _uiState

    init {
        combine(
            repository.observeCompanySettings(),
            repository.observeQuotations(),
            repository.observeInvoices(),
            repository.observeTotalOutstanding(),
            repository.observeLowStockItems()
        ) { settings, quotations, invoices, outstanding, lowStock ->
            DashboardUiState(
                companySettings = settings ?: CompanySettings(),
                quotationCount = quotations.size,
                invoiceCount = invoices.size,
                unpaidInvoiceCount = invoices.count {
                    it.invoice.status == InvoiceStatus.UNPAID || it.invoice.status == InvoiceStatus.PARTIALLY_PAID || it.invoice.status == InvoiceStatus.OVERDUE
                },
                totalOutstanding = outstanding,
                lowStockCount = lowStock.size
            )
        }.onEach { _uiState.value = it }.launchIn(viewModelScope)
    }
}
