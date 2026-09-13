package com.foxmotorspares.app.ui.quotations

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.Item
import com.foxmotorspares.app.data.entity.Quotation
import com.foxmotorspares.app.data.entity.QuotationLineItem
import com.foxmotorspares.app.data.entity.QuotationStatus
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.repository.computeTotals
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class LineItemDraft(
    val key: Long = System.nanoTime(),
    val itemId: Long? = null,
    val description: String = "",
    val quantity: Double = 1.0,
    val unitPrice: Double = 0.0
) {
    val lineTotal: Double get() = quantity * unitPrice
}

data class QuotationEditState(
    val quoteNumber: String = "",
    val customerId: Long? = null,
    val validityDays: Int = 14,
    val taxRatePercent: Double = 0.0,
    val notes: String = "",
    val lineItems: List<LineItemDraft> = listOf(LineItemDraft()),
    val isExisting: Boolean = false,
    val saved: Boolean = false,
    val savedId: Long = 0
) {
    val subtotal: Double get() = lineItems.sumOf { it.lineTotal }
    val taxAmount: Double get() = subtotal * (taxRatePercent / 100.0)
    val total: Double get() = subtotal + taxAmount
}

class QuotationEditViewModel(
    private val repository: FoxRepository,
    private val quotationId: Long
) : ViewModel() {

    private val _state = MutableStateFlow(QuotationEditState())
    val state: StateFlow<QuotationEditState> = _state

    val customers: StateFlow<List<Customer>> = repository.observeCustomers()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val inventoryItems: StateFlow<List<Item>> = repository.observeItems()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        viewModelScope.launch {
            if (quotationId == 0L) {
                val settings = repository.getCompanySettings()
                _state.value = _state.value.copy(
                    quoteNumber = repository.nextQuoteNumber(),
                    validityDays = settings.quotationValidityDays,
                    taxRatePercent = settings.defaultTaxRatePercent
                )
            } else {
                repository.getQuotation(quotationId)?.let { withLines ->
                    _state.value = QuotationEditState(
                        quoteNumber = withLines.quotation.quoteNumber,
                        customerId = withLines.quotation.customerId,
                        taxRatePercent = withLines.quotation.taxRatePercent,
                        notes = withLines.quotation.notes,
                        lineItems = withLines.lineItems.sortedBy { it.sortOrder }.map {
                            LineItemDraft(itemId = it.itemId, description = it.description, quantity = it.quantity, unitPrice = it.unitPrice)
                        }.ifEmpty { listOf(LineItemDraft()) },
                        isExisting = true
                    )
                }
            }
        }
    }

    fun setCustomer(customerId: Long) {
        _state.value = _state.value.copy(customerId = customerId)
    }

    fun setTaxRate(rate: Double) {
        _state.value = _state.value.copy(taxRatePercent = rate)
    }

    fun setNotes(notes: String) {
        _state.value = _state.value.copy(notes = notes)
    }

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
        updateLine(key) {
            it.copy(itemId = item.id, description = item.name, unitPrice = item.unitPrice)
        }
    }

    fun save() {
        val current = _state.value
        val customerId = current.customerId ?: return
        val validLines = current.lineItems.filter { it.description.isNotBlank() && it.quantity > 0 }
        if (validLines.isEmpty()) return

        viewModelScope.launch {
            val totals = computeTotals(validLines.map { it.lineTotal }, current.taxRatePercent)
            val quotation = Quotation(
                id = if (current.isExisting) quotationId else 0,
                quoteNumber = current.quoteNumber,
                customerId = customerId,
                validUntil = System.currentTimeMillis() + current.validityDays * 24L * 60 * 60 * 1000,
                status = QuotationStatus.DRAFT,
                notes = current.notes,
                taxRatePercent = current.taxRatePercent,
                subtotal = totals.subtotal,
                taxAmount = totals.taxAmount,
                total = totals.total
            )
            val lineItems = validLines.map {
                QuotationLineItem(
                    quotationId = 0,
                    itemId = it.itemId,
                    description = it.description,
                    quantity = it.quantity,
                    unitPrice = it.unitPrice,
                    lineTotal = it.lineTotal
                )
            }
            val id = repository.saveQuotation(quotation, lineItems)
            _state.value = _state.value.copy(saved = true, savedId = id)
        }
    }
}
