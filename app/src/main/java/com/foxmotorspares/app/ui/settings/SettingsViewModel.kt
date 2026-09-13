package com.foxmotorspares.app.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.repository.FoxRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

class SettingsViewModel(private val repository: FoxRepository) : ViewModel() {
    private val _settings = MutableStateFlow(CompanySettings())
    val settings: StateFlow<CompanySettings> = _settings
    private val _savedTick = MutableStateFlow(0)
    val savedTick: StateFlow<Int> = _savedTick

    init {
        viewModelScope.launch {
            _settings.value = repository.getCompanySettings()
        }
    }

    fun update(transform: (CompanySettings) -> CompanySettings) {
        _settings.value = transform(_settings.value)
    }

    fun save() {
        viewModelScope.launch {
            repository.saveCompanySettings(_settings.value)
            _savedTick.value += 1
        }
    }
}
