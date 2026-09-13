package com.foxmotorspares.app.ui.items

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.Item
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class ItemsListViewModel(private val repository: FoxRepository) : ViewModel() {
    val items: StateFlow<List<Item>> = repository.observeItems()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
}

class ItemEditViewModel(private val repository: FoxRepository, private val itemId: Long) : ViewModel() {
    private val _item = MutableStateFlow(Item(name = ""))
    val item: StateFlow<Item> = _item
    private val _saved = MutableStateFlow(false)
    val saved: StateFlow<Boolean> = _saved

    init {
        if (itemId != 0L) {
            viewModelScope.launch {
                repository.getItem(itemId)?.let { _item.value = it }
            }
        }
    }

    fun update(transform: (Item) -> Item) {
        _item.value = transform(_item.value)
    }

    fun save() {
        viewModelScope.launch {
            if (_item.value.name.isNotBlank()) {
                repository.saveItem(_item.value)
                _saved.value = true
            }
        }
    }
}
