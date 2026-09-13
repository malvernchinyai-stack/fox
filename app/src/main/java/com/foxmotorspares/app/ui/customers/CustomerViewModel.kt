package com.foxmotorspares.app.ui.customers

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class CustomersListViewModel(private val repository: FoxRepository) : ViewModel() {
    val customers: StateFlow<List<Customer>> = repository.observeCustomers()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
}

class CustomerEditViewModel(private val repository: FoxRepository, private val customerId: Long) : ViewModel() {
    private val _customer = MutableStateFlow(Customer(name = ""))
    val customer: StateFlow<Customer> = _customer
    private val _saved = MutableStateFlow(false)
    val saved: StateFlow<Boolean> = _saved

    init {
        if (customerId != 0L) {
            viewModelScope.launch {
                repository.getCustomer(customerId)?.let { _customer.value = it }
            }
        }
    }

    fun update(transform: (Customer) -> Customer) {
        _customer.value = transform(_customer.value)
    }

    fun save() {
        viewModelScope.launch {
            if (_customer.value.name.isNotBlank()) {
                repository.saveCustomer(_customer.value)
                _saved.value = true
            }
        }
    }
}
