package com.foxmotorspares.app.ui.customers

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.FoxTopBar

@Composable
fun CustomerEditScreen(
    repository: FoxRepository,
    customerId: Long,
    onBack: () -> Unit
) {
    val viewModel: CustomerEditViewModel = viewModel(
        factory = SimpleViewModelFactory { CustomerEditViewModel(repository, customerId) }
    )
    val customer by viewModel.customer.collectAsStateWithLifecycle()
    val saved by viewModel.saved.collectAsStateWithLifecycle()

    LaunchedEffect(saved) {
        if (saved) onBack()
    }

    Scaffold(
        topBar = { FoxTopBar(title = if (customerId == 0L) "New Customer" else "Edit Customer", onBack = onBack) }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            OutlinedTextField(
                value = customer.name,
                onValueChange = { v -> viewModel.update { it.copy(name = v) } },
                label = { Text("Name *") },
                modifier = Modifier.fillMaxWidth()
            )
            SpacerV()
            OutlinedTextField(
                value = customer.phone,
                onValueChange = { v -> viewModel.update { it.copy(phone = v) } },
                label = { Text("Phone") },
                modifier = Modifier.fillMaxWidth()
            )
            SpacerV()
            OutlinedTextField(
                value = customer.email,
                onValueChange = { v -> viewModel.update { it.copy(email = v) } },
                label = { Text("Email") },
                modifier = Modifier.fillMaxWidth()
            )
            SpacerV()
            OutlinedTextField(
                value = customer.address,
                onValueChange = { v -> viewModel.update { it.copy(address = v) } },
                label = { Text("Address") },
                modifier = Modifier.fillMaxWidth()
            )
            SpacerV()
            OutlinedTextField(
                value = customer.notes,
                onValueChange = { v -> viewModel.update { it.copy(notes = v) } },
                label = { Text("Notes") },
                modifier = Modifier.fillMaxWidth()
            )
            SpacerV()
            Button(
                onClick = { viewModel.save() },
                modifier = Modifier.fillMaxWidth(),
                enabled = customer.name.isNotBlank()
            ) {
                Text("Save Customer")
            }
        }
    }
}

@Composable
private fun SpacerV() {
    androidx.compose.foundation.layout.Spacer(modifier = Modifier.padding(vertical = 6.dp))
}
