package com.foxmotorspares.app.ui.invoices

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.Invoice
import com.foxmotorspares.app.data.entity.InvoiceLineItem
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.data.entity.Item
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.repository.computeTotals
import com.foxmotorspares.app.ui.quotations.LineItemDraft
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class InvoiceEditState(
    val invoiceNumber: String = "",
    val customerId: Long? = null,
    val dueInDays: Int = 7,
    val taxRatePercent: Double = 0.0,
    val notes: String = "",
    val lineItems: List<LineItemDraft> = listOf(LineItemDraft()),
    val isExisting: Boolean = false,
    val existingAmountPaid: Double = 0.0,
    val existingStatus: InvoiceStatus = InvoiceStatus.UNPAID,
    val saved: Boolean = false,
    val savedId: Long = 0
) {
    val subtotal: Double get() = lineItems.sumOf { it.lineTotal }
    val taxAmount: Double get() = subtotal * (taxRatePercent / 100.0)
    val total: Double get() = subtotal + taxAmount
}

class InvoiceEditViewModel(
    private val repository: FoxRepository,
    private val invoiceId: Long
) : ViewModel() {

    private val _state = MutableStateFlow(InvoiceEditState())
    val state: StateFlow<InvoiceEditState> = _state

    val customers: StateFlow<List<Customer>> = repository.observeCustomers()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val inventoryItems: StateFlow<List<Item>> = repository.observeItems()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        viewModelScope.launch {
            if (invoiceId == 0L) {
                val settings = repository.getCompanySettings()
                _state.value = _state.value.copy(
                    invoiceNumber = repository.nextInvoiceNumber(),
                    dueInDays = settings.invoiceDueDays,
                    taxRatePercent = settings.defaultTaxRatePercent
                )
            } else {
                repository.getInvoice(invoiceId)?.let { withLines ->
                    _state.value = InvoiceEditState(
                        invoiceNumber = withLines.invoice.invoiceNumber,
                        customerId = withLines.invoice.customerId,
                        taxRatePercent = withLines.invoice.taxRatePercent,
                        notes = withLines.invoice.notes,
                        lineItems = withLines.lineItems.sortedBy { it.sortOrder }.map {
                            LineItemDraft(itemId = it.itemId, description = it.description, quantity = it.quantity, unitPrice = it.unitPrice)
                        }.ifEmpty { listOf(LineItemDraft()) },
                        isExisting = true,
                        existingAmountPaid = withLines.invoice.amountPaid,
                        existingStatus = withLines.invoice.status
                    )
                }
            }
        }
    }

    fun setCustomer(customerId: Long) { _state.value = _state.value.copy(customerId = customerId) }
    fun setTaxRate(rate: Double) { _state.value = _state.value.copy(taxRatePercent = rate) }
    fun setNotes(notes: String) { _state.value = _state.value.copy(notes = notes) }

    fun addLine() {
        _state.value = _state.value.copy(lineItems = _state.value.lineItems + LineItemDraft())
    }

    fun updateLine(key: Long, transform: (LineItemDraft) -> LineItemDraft) {
        _state.value = _state.value.copy(
            lineItems = _state.value.lineItems.map { if (it.key == key) transform(it) else it }
        )
    }

    fun removeLine(key: Long) {
        val remaining = _state.value.lineItems.filterNot { it.key == key }
        _state.value = _state.value.copy(lineItems = remaining.ifEmpty { listOf(LineItemDraft()) })
    }

    fun pickInventoryItem(key: Long, item: Item) {
        updateLine(key) { it.copy(itemId = item.id, description = item.name, unitPrice = item.unitPrice) }
    }

    fun save() {
        val current = _state.value
        val customerId = current.customerId ?: return
        val validLines = current.lineItems.filter { it.description.isNotBlank() && it.quantity > 0 }
        if (validLines.isEmpty()) return

        viewModelScope.launch {
            val totals = computeTotals(validLines.map { it.lineTotal }, current.taxRatePercent)
            val invoice = Invoice(
                id = if (current.isExisting) invoiceId else 0,
                invoiceNumber = current.invoiceNumber,
                customerId = customerId,
                dueDate = System.currentTimeMillis() + current.dueInDays * 24L * 60 * 60 * 1000,
                status = current.existingStatus,
                notes = current.notes,
                taxRatePercent = current.taxRatePercent,
                subtotal = totals.subtotal,
                taxAmount = totals.taxAmount,
                total = totals.total,
                amountPaid = current.existingAmountPaid
            )
            val lineItems = validLines.map {
                InvoiceLineItem(
                    invoiceId = 0,
                    itemId = it.itemId,
                    description = it.description,
                    quantity = it.quantity,
                    unitPrice = it.unitPrice,
                    lineTotal = it.lineTotal
                )
            }
            val id = repository.saveInvoice(invoice, lineItems)
            _state.value = _state.value.copy(saved = true, savedId = id)
        }
    }
}
